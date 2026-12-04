use std::collections::{HashMap, HashSet};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_shell::{
    process::{CommandChild, CommandEvent},
    ShellExt,
};

/// Tracks running yt-dlp children so downloads (especially live recordings) can
/// be stopped, and remembers which ones the user cancelled on purpose.
#[derive(Default)]
struct Registry {
    children: Mutex<HashMap<String, CommandChild>>,
    cancelled: Mutex<HashSet<String>>,
}

#[derive(Clone, serde::Serialize)]
struct VideoInfo {
    title: String,
    thumbnail: String,
    duration: String,
    live_status: String,
    live_start: i64,
}

#[derive(Clone, serde::Serialize)]
struct Progress {
    id: String,
    percent: f64,
    downloaded: String,
    total: String,
    speed: String,
    eta: String,
    frag_index: i64,
    frag_count: i64,
}

#[derive(Clone, serde::Serialize)]
struct DoneEvent {
    id: String,
    file: Option<String>,
    size: Option<String>,
    stopped: bool,
}

#[derive(Clone, serde::Serialize)]
struct ErrorEvent {
    id: String,
    message: String,
}

// yt-dlp and ffmpeg are embedded in the app binary and extracted to the local
// app-data dir on first run, so the whole app ships as a single self-contained
// .exe (no sidecar files needed for the portable build).
const YT_DLP_BYTES: &[u8] = include_bytes!("../binaries/yt-dlp-x86_64-pc-windows-msvc.exe");
const FFMPEG_BYTES: &[u8] = include_bytes!("../binaries/ffmpeg-x86_64-pc-windows-msvc.exe");
// QuickJS: YouTube extraction now requires a JavaScript runtime to solve the
// player's "n" challenge. Without one, yt-dlp falls back to the android_vr
// client, whose formats need a PO token and return HTTP 403. qjs is ~2MB.
const QJS_BYTES: &[u8] = include_bytes!("../binaries/qjs-x86_64-pc-windows-msvc.exe");

/// Extracts yt-dlp.exe + ffmpeg.exe into the app-data `bin` dir (once per app
/// version) and returns that dir.
fn ensure_bins(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("bin");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    // Marker includes the embedded binary sizes so swapping in a new yt-dlp or
    // ffmpeg re-extracts even without an app version bump (e.g. during dev).
    let marker = dir.join(format!(
        "ready-{}-{}-{}-{}",
        env!("CARGO_PKG_VERSION"),
        YT_DLP_BYTES.len(),
        FFMPEG_BYTES.len(),
        QJS_BYTES.len()
    ));
    if !marker.exists() {
        std::fs::write(dir.join("yt-dlp.exe"), YT_DLP_BYTES).map_err(|e| e.to_string())?;
        std::fs::write(dir.join("ffmpeg.exe"), FFMPEG_BYTES).map_err(|e| e.to_string())?;
        std::fs::write(dir.join("qjs.exe"), QJS_BYTES).map_err(|e| e.to_string())?;
        let _ = std::fs::write(&marker, b"");
    }
    Ok(dir)
}

/// Args that let yt-dlp reach real https formats. The JS runtime solves the
/// player challenge, and `web_embedded` is tried before the default clients
/// because the defaults resolve to android_vr / SABR-only formats that 403.
/// Live keeps the default client order, whose combined HLS formats are what
/// the recording path relies on.
fn extraction_args(bin: &std::path::Path, live: bool) -> Vec<String> {
    let mut args = vec![
        "--js-runtimes".into(),
        format!("quickjs:{}", bin.join("qjs.exe").to_string_lossy()),
    ];
    if !live {
        args.push("--extractor-args".into());
        args.push("youtube:player_client=web_embedded,default".into());
    }
    args
}

/// yt-dlp goes stale quickly: YouTube keeps changing its player, and a copy
/// that is a few months old starts failing every download with HTTP 403. Ask
/// yt-dlp to update itself (at most once a day) so downloads keep working
/// without waiting for an app release.
fn refresh_yt_dlp(dir: &std::path::Path) {
    const DAY: std::time::Duration = std::time::Duration::from_secs(24 * 60 * 60);
    let stamp = dir.join("last-update-check");
    let checked_today = std::fs::metadata(&stamp)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.elapsed().ok())
        .is_some_and(|age| age < DAY);
    if checked_today {
        return;
    }

    let mut cmd = std::process::Command::new(dir.join("yt-dlp.exe"));
    cmd.arg("-U");
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    // Only stamp on success, so a failed check (offline) retries next launch.
    if let Ok(out) = cmd.output() {
        if out.status.success() {
            let _ = std::fs::write(&stamp, b"");
        }
    }
}

fn yt_dlp_in(dir: &std::path::Path) -> String {
    dir.join("yt-dlp.exe").to_string_lossy().into_owned()
}

fn format_size(bytes: u64) -> String {
    let b = bytes as f64;
    const KB: f64 = 1024.0;
    const MB: f64 = KB * 1024.0;
    const GB: f64 = MB * 1024.0;
    if b >= GB {
        format!("{:.2} GB", b / GB)
    } else if b >= MB {
        format!("{:.1} MB", b / MB)
    } else {
        format!("{:.0} KB", b / KB)
    }
}

#[tauri::command]
fn default_download_dir(app: AppHandle) -> Result<String, String> {
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
fn open_folder(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Stops a running download/recording. The kept file (for live, a playable .ts)
/// is reported as a stopped completion rather than an error.
#[tauri::command]
fn cancel_download(app: AppHandle, id: String) -> Result<(), String> {
    let reg = app.state::<Registry>();
    reg.cancelled.lock().unwrap().insert(id.clone());
    let child = reg.children.lock().unwrap().remove(&id);
    if let Some(child) = child {
        // Kill the whole process tree (yt-dlp + any ffmpeg child) so the
        // recording actually stops, not just the parent.
        #[cfg(target_os = "windows")]
        {
            let pid = child.pid();
            let _ = std::process::Command::new("taskkill")
                .args(["/F", "/T", "/PID", &pid.to_string()])
                .spawn();
        }
        let _ = child.kill();
    }
    Ok(())
}

/// Fetches title/thumbnail/duration + live status. yt-dlp's stdout uses the
/// Windows ANSI codepage (mangles non-ASCII), so it writes to a UTF-8 temp file.
#[tauri::command]
async fn fetch_info(app: AppHandle, id: String, url: String) -> Result<VideoInfo, String> {
    let yt = yt_dlp_in(&ensure_bins(&app)?);
    let info_file = std::env::temp_dir().join(format!("ytdl-info-{id}.txt"));
    let _ = std::fs::remove_file(&info_file);
    let info_path = info_file.to_string_lossy().to_string();

    let output = app
        .shell()
        .command(yt)
        .args([
            "--encoding",
            "utf-8",
            "--no-playlist",
            "--no-warnings",
            "--simulate",
            "--print-to-file",
            "%(title)s\t%(thumbnail)s\t%(duration_string)s\t%(live_status)s\t%(release_timestamp)s\t%(timestamp)s",
            info_path.as_str(),
            url.as_str(),
        ])
        .output()
        .await
        .map_err(|e| e.to_string())?;

    let content = std::fs::read_to_string(&info_file).unwrap_or_default();
    let _ = std::fs::remove_file(&info_file);

    let line = content.lines().next().unwrap_or("").to_string();
    if line.trim().is_empty() {
        let err = String::from_utf8_lossy(&output.stderr);
        let msg = err
            .lines()
            .rev()
            .find(|l| l.contains("ERROR"))
            .unwrap_or("영상 정보를 가져오지 못했습니다")
            .to_string();
        return Err(msg);
    }

    let mut parts = line.splitn(6, '\t');
    let title = parts.next().unwrap_or("").to_string();
    let thumbnail = parts.next().unwrap_or("").to_string();
    let duration = parts.next().unwrap_or("").to_string();
    let live_status = parts.next().unwrap_or("").to_string();
    let release_ts = parts.next().unwrap_or("");
    let timestamp = parts.next().unwrap_or("");
    let parse_ts = |s: &str| s.trim().parse::<i64>().ok();
    let live_start = parse_ts(release_ts).or_else(|| parse_ts(timestamp)).unwrap_or(0);
    Ok(VideoInfo {
        title,
        thumbnail,
        duration,
        live_status,
        live_start,
    })
}

/// Downloads (or records, for live) a single URL, emitting progress/done/error
/// events tagged with `id`. Live streams are written directly to a playable
/// MPEG-TS file so stopping mid-recording still yields a usable video.
#[tauri::command]
async fn download(
    app: AppHandle,
    id: String,
    url: String,
    format: String,
    out_dir: String,
    live: bool,
    from_start: bool,
) -> Result<(), String> {
    let bin = ensure_bins(&app)?;
    let ffmpeg_location = bin.to_string_lossy().to_string();
    let out_template = format!("{}{}%(title)s.%(ext)s", out_dir, std::path::MAIN_SEPARATOR);

    let path_file = std::env::temp_dir().join(format!("ytdl-path-{id}.txt"));
    let _ = std::fs::remove_file(&path_file);
    let path_file_str = path_file.to_string_lossy().to_string();

    let mut args: Vec<String> = vec![
        "--ffmpeg-location".into(),
        ffmpeg_location,
        // Without this, Windows OS error strings arrive in the ANSI codepage
        // (cp949 here) and the UTF-8 read turns every Korean message to mojibake.
        "--encoding".into(),
        "utf-8".into(),
        "--no-playlist".into(),
        "--newline".into(),
        "--no-mtime".into(),
        "-o".into(),
        out_template,
        "--print-to-file".into(),
        "after_move:filepath".into(),
        path_file_str,
        "--progress-template".into(),
        "[PROG]\t%(progress._percent_str)s\t%(progress._downloaded_bytes_str)s\t%(progress._total_bytes_str)s\t%(progress._total_bytes_estimate_str)s\t%(progress._speed_str)s\t%(progress._eta_str)s\t%(progress.fragment_index)s\t%(progress.fragment_count)s".into(),
    ];

    args.extend(extraction_args(&bin, live));

    if live {
        // Record as a SINGLE combined stream written straight to an MPEG-TS file.
        // YouTube live offers combined HLS formats (e.g. itag 96) that ffmpeg writes
        // to one continuously-growing file — no separate streams to merge, so the
        // file never flickers and a stopped recording stays playable. Prefer those;
        // fall back to separate streams only if no combined format exists.
        args.push("--hls-use-mpegts".into());
        args.push("--no-part".into());
        if from_start {
            args.push("--live-from-start".into());
        }
        match format.as_str() {
            "mp3" => args.extend([
                "-x".into(),
                "--audio-format".into(),
                "mp3".into(),
            ]),
            "1080" => args.extend([
                "-f".into(),
                "b[height<=1080]/bv*[height<=1080]+ba/best".into(),
            ]),
            "720" => args.extend([
                "-f".into(),
                "b[height<=720]/bv*[height<=720]+ba/best".into(),
            ]),
            _ => args.extend(["-f".into(), "b/bv*+ba/best".into()]),
        }
    } else {
        match format.as_str() {
            "mp3" => args.extend([
                "-x".into(),
                "--audio-format".into(),
                "mp3".into(),
                "--audio-quality".into(),
                "0".into(),
            ]),
            "1080" => args.extend([
                "-f".into(),
                "bv*[height<=1080]+ba/b[height<=1080]".into(),
                "--merge-output-format".into(),
                "mp4".into(),
            ]),
            "720" => args.extend([
                "-f".into(),
                "bv*[height<=720]+ba/b[height<=720]".into(),
                "--merge-output-format".into(),
                "mp4".into(),
            ]),
            _ => args.extend([
                "-f".into(),
                "bv*+ba/b".into(),
                "--merge-output-format".into(),
                "mp4".into(),
            ]),
        }
    }

    args.push(url);

    let (mut rx, child) = app
        .shell()
        .command(yt_dlp_in(&bin))
        // Unbuffered output so progress lines flush immediately through the pipe
        // (otherwise Python block-buffers and the UI stalls at 0:00 / no speed).
        .env("PYTHONUNBUFFERED", "1")
        .args(args)
        .spawn()
        .map_err(|e| e.to_string())?;

    app.state::<Registry>()
        .children
        .lock()
        .unwrap()
        .insert(id.clone(), child);

    let mut err_buf: Vec<String> = Vec::new();

    while let Some(event) = rx.recv().await {
        match event {
            CommandEvent::Stdout(bytes) => {
                let line = String::from_utf8_lossy(&bytes);
                emit_progress(&app, &id, line.trim_end());
            }
            CommandEvent::Stderr(bytes) => {
                let line = String::from_utf8_lossy(&bytes).trim_end().to_string();
                // Live (hlsnative) prints progress to stderr, so parse [PROG] here too.
                if line.starts_with("[PROG]") {
                    emit_progress(&app, &id, &line);
                } else if !line.is_empty() {
                    err_buf.push(line);
                    if err_buf.len() > 6 {
                        err_buf.remove(0);
                    }
                }
            }
            CommandEvent::Error(err) => {
                let _ = app.emit(
                    "error",
                    ErrorEvent {
                        id: id.clone(),
                        message: err,
                    },
                );
            }
            CommandEvent::Terminated(payload) => {
                let reg = app.state::<Registry>();
                reg.children.lock().unwrap().remove(&id);
                let was_cancelled = reg.cancelled.lock().unwrap().remove(&id);

                let final_path = std::fs::read_to_string(&path_file).ok().and_then(|s| {
                    s.lines()
                        .map(|l| l.trim())
                        .filter(|l| !l.is_empty())
                        .last()
                        .map(|l| l.to_string())
                });
                let _ = std::fs::remove_file(&path_file);
                let size = final_path
                    .as_ref()
                    .and_then(|p| std::fs::metadata(p).ok())
                    .map(|m| format_size(m.len()));

                if was_cancelled {
                    let _ = app.emit(
                        "done",
                        DoneEvent {
                            id: id.clone(),
                            file: final_path,
                            size,
                            stopped: true,
                        },
                    );
                } else if payload.code == Some(0) {
                    let _ = app.emit(
                        "done",
                        DoneEvent {
                            id: id.clone(),
                            file: final_path,
                            size,
                            stopped: false,
                        },
                    );
                } else {
                    let message = err_buf
                        .iter()
                        .rev()
                        .find(|l| l.contains("ERROR"))
                        .cloned()
                        .or_else(|| err_buf.last().cloned())
                        .unwrap_or_else(|| format!("yt-dlp 종료 코드 {:?}", payload.code));
                    let _ = app.emit(
                        "error",
                        ErrorEvent {
                            id: id.clone(),
                            message,
                        },
                    );
                }
            }
            _ => {}
        }
    }

    Ok(())
}

fn emit_progress(app: &AppHandle, id: &str, line: &str) {
    let Some(rest) = line.strip_prefix("[PROG]\t") else {
        return;
    };
    let f: Vec<&str> = rest.split('\t').collect();
    let percent_str = f.first().copied().unwrap_or("").trim();
    let downloaded = f.get(1).copied().unwrap_or("").trim().to_string();
    let total_str = f.get(2).copied().unwrap_or("").trim();
    let estimate_str = f.get(3).copied().unwrap_or("").trim();
    let speed = f.get(4).copied().unwrap_or("").trim().to_string();
    let eta = f.get(5).copied().unwrap_or("").trim().to_string();
    let total = if !total_str.is_empty() && total_str != "N/A" {
        total_str.to_string()
    } else {
        estimate_str.to_string()
    };
    let percent = percent_str
        .trim_end_matches('%')
        .trim()
        .parse::<f64>()
        .unwrap_or(0.0);
    let parse_i = |s: &str| s.trim().parse::<i64>().unwrap_or(0);
    let frag_index = f.get(6).map(|s| parse_i(s)).unwrap_or(0);
    let frag_count = f.get(7).map(|s| parse_i(s)).unwrap_or(0);
    let _ = app.emit(
        "progress",
        Progress {
            id: id.to_string(),
            percent,
            downloaded,
            total,
            speed,
            eta,
            frag_index,
            frag_count,
        },
    );
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .manage(Registry::default());

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    }

    builder
        .setup(|app| {
            // Extract the embedded binaries at startup and bring yt-dlp up to
            // date, in the background so the window still opens immediately.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                if let Ok(dir) = ensure_bins(&handle) {
                    refresh_yt_dlp(&dir);
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            download,
            fetch_info,
            cancel_download,
            open_folder,
            default_download_dir
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
