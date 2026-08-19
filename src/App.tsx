import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { getVersion } from "@tauri-apps/api/app";
import "./App.css";

type Lang = "ko" | "en";

type Strings = {
  title: string;
  subtitle: string;
  browse: string;
  addDownload: string;
  addDownloadN: (n: number) => string;
  urlPlaceholder: string;
  queuedLabel: string;
  queuedCount: (n: number) => string;
  loadingTitle: string;
  preparing: string;
  eta: (e: string) => string;
  recording: string;
  broadcastAt: string;
  done: string;
  stopped: string;
  openFolder: string;
  reDownload: string;
  retry: string;
  stop: string;
  stopRec: string;
  remove: string;
  liveModalTitle: string;
  liveModalDesc: string;
  recordFromNow: string;
  recordFromNowDesc: string;
  recordFromStart: string;
  recordFromStartDesc: string;
  cancel: string;
  settings: string;
  language: string;
  saveLocation: string;
  change: string;
  welcomeTitle: string;
  welcomeDesc: string;
  getStarted: string;
  update: string;
  checkUpdate: string;
  checking: string;
  upToDate: string;
  checkFailed: string;
  currentVersion: (v: string) => string;
  updateAvailable: string;
  newVersion: (v: string) => string;
  updateNow: string;
  later: string;
  downloadingUpdate: string;
  restarting: string;
  idle: string;
  downloading: (n: number) => string;
  total: (n: number) => string;
  clearFinished: string;
  fmtBest: string;
  fmtAudio: string;
  badgeBest: string;
  errUnavailable: string;
  errPrivate: string;
  errAge: string;
  errMembers: string;
  errGeo: string;
  errFormat: string;
  errNetwork: string;
  errInvalidUrl: string;
};

const STRINGS: Record<Lang, Strings> = {
  ko: {
    title: "YouTube 다운로더",
    subtitle: "링크를 붙여넣고 동영상으로 저장하세요 · 여러 개도 한번에",
    browse: "찾아보기",
    addDownload: "다운로드 추가",
    addDownloadN: (n) => `${n}개 다운로드`,
    urlPlaceholder:
      "https://www.youtube.com/watch?v=...\n여러 링크는 줄바꿈이나 공백으로 구분해 붙여넣으세요",
    queuedLabel: "순서 대기 중…",
    queuedCount: (n) => `대기 ${n}개`,
    loadingTitle: "제목 불러오는 중…",
    preparing: "다운로드 준비 중…",
    eta: (e) => `남은 ${e}`,
    recording: "녹화 중",
    broadcastAt: "방송",
    done: "완료",
    stopped: "녹화 중지됨 (저장됨)",
    openFolder: "폴더 열기",
    reDownload: "다시 받기",
    retry: "다시 시도",
    stop: "중지",
    stopRec: "녹화 중지",
    remove: "목록에서 제거",
    liveModalTitle: "실시간 방송입니다",
    liveModalDesc: "어떻게 녹화할까요?",
    recordFromNow: "지금부터 녹화",
    recordFromNowDesc: "현재 시점부터 방송 종료(또는 중지)까지",
    recordFromStart: "처음부터 받기",
    recordFromStartDesc: "방송 시작점부터 전체 · 용량이 클 수 있음",
    cancel: "취소",
    settings: "설정",
    language: "언어",
    saveLocation: "저장 위치",
    change: "변경",
    welcomeTitle: "저장 위치를 정해주세요",
    welcomeDesc: "다운로드한 영상이 저장될 폴더입니다. 나중에 설정에서 바꿀 수 있어요.",
    getStarted: "시작하기",
    update: "업데이트",
    checkUpdate: "업데이트 확인",
    checking: "확인 중…",
    upToDate: "최신 버전입니다",
    checkFailed: "업데이트 확인 실패",
    currentVersion: (v) => `현재 버전 v${v}`,
    updateAvailable: "업데이트가 있습니다",
    newVersion: (v) => `새 버전 v${v}`,
    updateNow: "지금 업데이트",
    later: "나중에",
    downloadingUpdate: "다운로드 중…",
    restarting: "설치 후 재시작합니다…",
    idle: "대기 중",
    downloading: (n) => `다운로드 중 ${n}개`,
    total: (n) => `전체 ${n}개`,
    clearFinished: "완료 항목 지우기",
    fmtBest: "최고 화질",
    fmtAudio: "음원 (mp3)",
    badgeBest: "최고화질",
    errUnavailable: "삭제되었거나 비공개된 영상입니다",
    errPrivate: "비공개 영상입니다 (접근 권한 필요)",
    errAge: "연령 제한 영상이라 받을 수 없습니다",
    errMembers: "채널 멤버십 전용 영상입니다",
    errGeo: "현재 지역에서 볼 수 없는 영상입니다",
    errFormat: "선택한 화질을 사용할 수 없습니다",
    errNetwork: "네트워크 오류입니다. 인터넷 연결을 확인하세요",
    errInvalidUrl: "유효한 유튜브 링크가 아닙니다",
  },
  en: {
    title: "YouTube Downloader",
    subtitle: "Paste links and save them as videos · multiple at once",
    browse: "Browse",
    addDownload: "Add download",
    addDownloadN: (n) => `Download ${n} videos`,
    urlPlaceholder:
      "https://www.youtube.com/watch?v=...\nPaste multiple links separated by new lines or spaces",
    queuedLabel: "Waiting in queue…",
    queuedCount: (n) => `${n} queued`,
    loadingTitle: "Loading title…",
    preparing: "Preparing…",
    eta: (e) => `ETA ${e}`,
    recording: "Recording",
    broadcastAt: "Live",
    done: "Done",
    stopped: "Recording stopped (saved)",
    openFolder: "Open folder",
    reDownload: "Re-download",
    retry: "Retry",
    stop: "Stop",
    stopRec: "Stop recording",
    remove: "Remove from list",
    liveModalTitle: "This is a live stream",
    liveModalDesc: "How do you want to record it?",
    recordFromNow: "Record from now",
    recordFromNowDesc: "From now until it ends (or you stop)",
    recordFromStart: "Record from the start",
    recordFromStartDesc: "The whole stream from its start · can be large",
    cancel: "Cancel",
    settings: "Settings",
    language: "Language",
    saveLocation: "Save location",
    change: "Change",
    welcomeTitle: "Choose a save location",
    welcomeDesc: "Where your downloads will be saved. You can change it later in settings.",
    getStarted: "Get started",
    update: "Updates",
    checkUpdate: "Check for updates",
    checking: "Checking…",
    upToDate: "You're up to date",
    checkFailed: "Update check failed",
    currentVersion: (v) => `Version v${v}`,
    updateAvailable: "Update available",
    newVersion: (v) => `Version v${v}`,
    updateNow: "Update now",
    later: "Later",
    downloadingUpdate: "Downloading…",
    restarting: "Installing and restarting…",
    idle: "Idle",
    downloading: (n) => `${n} downloading`,
    total: (n) => `${n} total`,
    clearFinished: "Clear finished",
    fmtBest: "Best quality",
    fmtAudio: "Audio (mp3)",
    badgeBest: "Best",
    errUnavailable: "This video is unavailable or has been removed",
    errPrivate: "This is a private video (access required)",
    errAge: "Age-restricted video — can't download",
    errMembers: "Members-only video",
    errGeo: "Not available in your country",
    errFormat: "The selected quality isn't available",
    errNetwork: "Network error — check your internet connection",
    errInvalidUrl: "Not a valid YouTube link",
  },
};

const FORMAT_VALUES = ["best", "1080", "720", "mp3"];

function formatLabel(value: string, t: Strings): string {
  if (value === "best") return t.fmtBest;
  if (value === "mp3") return t.fmtAudio;
  return `${value}p`;
}

function formatBadge(value: string, t: Strings): string {
  if (value === "best") return t.badgeBest;
  if (value === "mp3") return "mp3";
  return `${value}p`;
}

function friendlyError(raw: string, t: Strings): string {
  const r = raw.toLowerCase();
  if (r.includes("video unavailable") || r.includes("has been removed"))
    return t.errUnavailable;
  if (r.includes("private video")) return t.errPrivate;
  if (r.includes("confirm your age") || r.includes("age-restricted"))
    return t.errAge;
  if (r.includes("members")) return t.errMembers;
  if (r.includes("not available in your country") || r.includes("geo"))
    return t.errGeo;
  if (r.includes("requested format is not available")) return t.errFormat;
  if (
    r.includes("getaddrinfo") ||
    r.includes("failed to resolve") ||
    r.includes("connection") ||
    r.includes("timed out") ||
    r.includes("urlopen error") ||
    r.includes("[errno")
  )
    return t.errNetwork;
  if (
    r.includes("is not a valid url") ||
    r.includes("unsupported url") ||
    r.includes("[generic]") ||
    r.includes("404") ||
    r.includes("unable to download webpage")
  )
    return t.errInvalidUrl;
  return raw;
}

type ItemStatus = "queued" | "downloading" | "done" | "error";

// How many downloads run at the same time; the rest wait in the queue.
const MAX_CONCURRENT = 3;

type DownloadItem = {
  id: string;
  url: string;
  format: string;
  title: string;
  thumbnail: string;
  duration: string;
  liveStatus: string;
  liveStart?: number;
  status: ItemStatus;
  stopped: boolean;
  percent: number;
  downloaded: string;
  total: string;
  speed: string;
  eta: string;
  file?: string;
  size?: string;
  error?: string;
  startedAt?: number;
  fromStart?: boolean;
  fragIndex?: number;
  fragCount0?: number;
  outDir: string;
  // Set once fetch_info resolves (or fails) — queued items wait for this so
  // live streams can be routed to the recording modal instead of auto-started.
  infoReady?: boolean;
  pendingLive?: boolean;
  // Automatic retries already spent on transient errors (YouTube 403s).
  autoRetries?: number;
};

// YouTube intermittently rejects download URLs with 403; a fresh yt-dlp run
// re-extracts them, so retry silently before surfacing the error.
const MAX_AUTO_RETRIES = 2;

type LiveModal = {
  id: string;
  url: string;
  format: string;
  outDir: string;
  title: string;
  isNew: boolean;
};

type VideoInfo = {
  title: string;
  thumbnail: string;
  duration: string;
  live_status: string;
  live_start: number;
};
type ProgressEvt = {
  id: string;
  percent: number;
  downloaded: string;
  total: string;
  speed: string;
  eta: string;
  frag_index: number;
  frag_count: number;
};
type DoneEvt = { id: string; file?: string; size?: string; stopped: boolean };
type ErrorEvt = { id: string; message: string };

// Identifies a video across its URL forms, so youtu.be/ID, /live/ID and
// watch?v=ID all collapse to one entry. Non-YouTube links fall back to the
// URL itself.
function videoKey(url: string): string {
  return extractVideoId(url) ?? url;
}

// Splits pasted text into individual URLs (newline/space/comma separated),
// keeping only things that look like links. Deduplicates by video rather than
// by URL text: the same video queued twice writes to the same output file, and
// whichever download finishes first renames the .part out from under the other.
function parseUrls(text: string, taken: Set<string> = new Set()): string[] {
  const seen = new Set(taken);
  const urls: string[] = [];
  for (const token of text.split(/[\s,]+/)) {
    const s = token.trim();
    if (!/^https?:\/\//i.test(s) && !/^(www\.)?youtu/i.test(s)) continue;
    const key = videoKey(s);
    if (seen.has(key)) continue;
    seen.add(key);
    urls.push(s);
  }
  return urls;
}

function extractVideoId(url: string): string | null {
  const patterns = [
    /[?&]v=([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /\/shorts\/([A-Za-z0-9_-]{11})/,
    /\/embed\/([A-Za-z0-9_-]{11})/,
    /\/live\/([A-Za-z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

function thumbFor(id: string | null): string {
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "";
}

function fmtElapsed(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

// Use the saved choice if any, otherwise follow the system/OS language.
function detectLang(): Lang {
  const saved = localStorage.getItem("lang");
  if (saved === "ko" || saved === "en") return saved;
  const sys = navigator.languages?.[0] || navigator.language || "en";
  return sys.toLowerCase().startsWith("ko") ? "ko" : "en";
}

function App() {
  const [lang, setLang] = useState<Lang>(detectLang);
  const [url, setUrl] = useState("");
  const [format, setFormat] = useState("best");
  const [outDir, setOutDir] = useState<string>(
    () => localStorage.getItem("outDir") || ""
  );
  const [items, setItems] = useState<DownloadItem[]>([]);
  // Live links wait here for the user's record-mode choice; shown one at a time.
  const [liveQueue, setLiveQueue] = useState<LiveModal[]>([]);
  const liveModal = liveQueue[0] ?? null;
  // Guards against the scheduler double-starting an item across re-renders.
  const startedRef = useRef<Set<string>>(new Set());
  // Live view of items for event listeners registered once on mount.
  const itemsRef = useRef<DownloadItem[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [firstRun, setFirstRun] = useState(false);
  const [appVersion, setAppVersion] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<"idle" | "latest" | "error">(
    "idle"
  );
  const [updateInfo, setUpdateInfo] = useState<{
    version: string;
    notes: string;
    status: "available" | "downloading" | "ready";
    progress: number;
  } | null>(null);
  const updateRef = useRef<Update | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const t = STRINGS[lang];

  useEffect(() => {
    localStorage.setItem("lang", lang);
  }, [lang]);

  // First launch only: no saved folder yet → use Downloads and ask via modal.
  useEffect(() => {
    if (localStorage.getItem("outDir")) return;
    invoke<string>("default_download_dir")
      .then((d) => {
        setOutDir(d);
        setFirstRun(true);
      })
      .catch(() => setFirstRun(true));
  }, []);

  // Read app version and silently check for updates on startup.
  useEffect(() => {
    getVersion()
      .then(setAppVersion)
      .catch(() => {});
    checkForUpdates(false);
  }, []);

  async function checkForUpdates(manual: boolean) {
    if (checking) return;
    setChecking(true);
    if (manual) setCheckResult("idle");
    try {
      const update = await check();
      if (update) {
        updateRef.current = update;
        setSettingsOpen(false);
        setUpdateInfo({
          version: update.version,
          notes: update.body ?? "",
          status: "available",
          progress: 0,
        });
      } else if (manual) {
        setCheckResult("latest");
      }
    } catch {
      if (manual) setCheckResult("error");
    } finally {
      setChecking(false);
    }
  }

  async function doUpdate() {
    const update = updateRef.current;
    if (!update) return;
    let total = 0;
    let downloaded = 0;
    setUpdateInfo((u) => (u ? { ...u, status: "downloading", progress: 0 } : u));
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          const pct = total > 0 ? (downloaded / total) * 100 : 0;
          setUpdateInfo((u) => (u ? { ...u, progress: pct } : u));
        } else if (event.event === "Finished") {
          setUpdateInfo((u) => (u ? { ...u, status: "ready", progress: 100 } : u));
        }
      });
      await relaunch();
    } catch {
      setUpdateInfo((u) => (u ? { ...u, status: "available" } : u));
    }
  }

  function patchItem(id: string, patch: Partial<DownloadItem>) {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...patch } : it))
    );
  }

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    const unlistens: Array<() => void> = [];

    listen<ProgressEvt>("progress", (e) => {
      const p = e.payload;
      setItems((prev) =>
        prev.map((it) => {
          if (it.id !== p.id) return it;
          const next: DownloadItem = {
            ...it,
            status: "downloading",
            percent: p.percent,
            downloaded: p.downloaded,
            total: p.total,
            speed: p.speed,
            eta: p.eta,
            fragIndex: p.frag_index,
          };
          // Capture the initial fragment count once (the live backlog size).
          if (!next.fragCount0 && p.frag_count > 0) next.fragCount0 = p.frag_count;
          return next;
        })
      );
    }).then((u) => unlistens.push(u));

    listen<DoneEvt>("done", (e) => {
      patchItem(e.payload.id, {
        status: "done",
        stopped: e.payload.stopped,
        percent: 100,
        file: e.payload.file,
        size: e.payload.size,
      });
    }).then((u) => unlistens.push(u));

    listen<ErrorEvt>("error", (e) => {
      const { id, message } = e.payload;
      const item = itemsRef.current.find((it) => it.id === id);
      const spent = item?.autoRetries ?? 0;
      // Transient YouTube 403: retry with a fresh yt-dlp run (re-extracts URLs)
      // instead of surfacing the error. Live recordings are excluded — retrying
      // those would silently restart the recording.
      if (
        item &&
        message.includes("403") &&
        item.liveStatus !== "is_live" &&
        spent < MAX_AUTO_RETRIES
      ) {
        patchItem(id, {
          autoRetries: spent + 1,
          status: "downloading",
          percent: 0,
          downloaded: "",
          total: "",
          speed: "",
          eta: "",
        });
        const retryItem = { ...item };
        setTimeout(() => runDownload(retryItem, false, false), 1500);
        return;
      }
      patchItem(id, { status: "error", error: message });
    }).then((u) => unlistens.push(u));

    return () => unlistens.forEach((u) => u());
  }, []);

  // Tick every second while something is downloading, to drive the live timer.
  const hasActiveDownload = items.some((it) => it.status === "downloading");
  useEffect(() => {
    if (!hasActiveDownload) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasActiveDownload]);

  function chooseOutDir(dir: string) {
    setOutDir(dir);
    localStorage.setItem("outDir", dir);
  }

  async function pickFolder() {
    const selected = await open({
      directory: true,
      defaultPath: outDir || undefined,
    });
    if (typeof selected === "string") chooseOutDir(selected);
  }

  function confirmFirstRun() {
    if (outDir) localStorage.setItem("outDir", outDir);
    setFirstRun(false);
  }

  function runDownload(
    item: Pick<DownloadItem, "id" | "url" | "format" | "outDir">,
    live: boolean,
    fromStart: boolean
  ) {
    startedRef.current.add(item.id);
    patchItem(item.id, { status: "downloading", startedAt: Date.now(), fromStart });
    invoke("download", {
      id: item.id,
      url: item.url,
      format: item.format,
      outDir: item.outDir,
      live,
      fromStart,
    }).catch((err) =>
      patchItem(item.id, { status: "error", error: String(err) })
    );
  }

  // Fetches title/thumbnail for a queued item, then either hands live streams
  // to the recording modal or releases the item to the download scheduler.
  async function fetchInfoFor(item: DownloadItem) {
    const vid = extractVideoId(item.url);
    try {
      const info = await invoke<VideoInfo>("fetch_info", {
        id: item.id,
        url: item.url,
      });
      const live = info.live_status === "is_live";
      patchItem(item.id, {
        title: info.title,
        duration: info.duration,
        thumbnail: info.thumbnail || thumbFor(vid),
        liveStatus: info.live_status,
        liveStart: info.live_start > 0 ? info.live_start : undefined,
        infoReady: true,
        pendingLive: live,
      });
      if (live) {
        setLiveQueue((prev) => [
          ...prev,
          {
            id: item.id,
            url: item.url,
            format: item.format,
            outDir: item.outDir,
            title: info.title,
            isNew: true,
          },
        ]);
      }
    } catch {
      // Info lookup failed — let the scheduler try the download anyway.
      patchItem(item.id, { infoReady: true });
    }
  }

  function startDownload() {
    const urls = parseUrls(url, unfinishedKeys);
    if (urls.length === 0 || !outDir) return;

    const chosenFormat = format;
    const chosenDir = outDir;
    const newItems: DownloadItem[] = urls.map((u) => ({
      id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      url: u,
      format: chosenFormat,
      title: "",
      thumbnail: thumbFor(extractVideoId(u)),
      duration: "",
      liveStatus: "",
      status: "queued",
      stopped: false,
      percent: 0,
      downloaded: "",
      total: "",
      speed: "",
      eta: "",
      outDir: chosenDir,
    }));
    setItems((prev) => [...newItems, ...prev]);
    setUrl("");
    newItems.forEach((item) => void fetchInfoFor(item));
  }

  // Scheduler: whenever a slot frees up, start the next queued item whose info
  // fetch has finished (live ones wait for the modal choice instead).
  useEffect(() => {
    const active = items.filter((it) => it.status === "downloading").length;
    const slots = MAX_CONCURRENT - active;
    if (slots <= 0) return;
    const ready = items.filter(
      (it) =>
        it.status === "queued" &&
        it.infoReady &&
        !it.pendingLive &&
        !startedRef.current.has(it.id)
    );
    ready.slice(0, slots).forEach((it) => runDownload(it, false, false));
  }, [items]);

  function confirmLive(fromStart: boolean) {
    const m = liveModal;
    if (!m) return;
    setLiveQueue((prev) => prev.slice(1));
    patchItem(m.id, {
      status: "downloading",
      stopped: false,
      percent: 0,
      downloaded: "",
      total: "",
      speed: "",
      eta: "",
      file: undefined,
      size: undefined,
      error: undefined,
      pendingLive: false,
    });
    runDownload(
      { id: m.id, url: m.url, format: m.format, outDir: m.outDir },
      true,
      fromStart
    );
  }

  function cancelLiveModal() {
    const m = liveModal;
    if (!m) return;
    setLiveQueue((prev) => prev.slice(1));
    if (m.isNew) setItems((prev) => prev.filter((it) => it.id !== m.id));
  }

  function retryItem(item: DownloadItem) {
    if (item.liveStatus === "is_live") {
      setLiveQueue((prev) => [
        ...prev,
        {
          id: item.id,
          url: item.url,
          format: item.format,
          outDir: item.outDir,
          title: item.title,
          isNew: false,
        },
      ]);
      return;
    }
    patchItem(item.id, {
      status: "downloading",
      stopped: false,
      percent: 0,
      downloaded: "",
      total: "",
      speed: "",
      eta: "",
      file: undefined,
      size: undefined,
      error: undefined,
      autoRetries: 0,
    });
    runDownload(item, false, false);
  }

  function stopItem(item: DownloadItem) {
    invoke("cancel_download", { id: item.id }).catch(() => {});
  }

  async function openItemFolder(item: DownloadItem) {
    await invoke("open_folder", { path: item.outDir });
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((it) => it.id !== id));
    setLiveQueue((prev) => prev.filter((m) => m.id !== id));
  }

  function clearFinished() {
    setItems((prev) =>
      prev.filter(
        (it) => it.status === "downloading" || it.status === "queued"
      )
    );
  }

  const activeCount = items.filter((it) => it.status === "downloading").length;
  const queuedCount = items.filter((it) => it.status === "queued").length;
  // Videos still heading for a file on disk; re-adding one would collide.
  const unfinishedKeys = new Set(
    items
      .filter((it) => it.status === "queued" || it.status === "downloading")
      .map((it) => videoKey(it.url))
  );
  const pendingUrls = parseUrls(url, unfinishedKeys);
  const canStart = pendingUrls.length > 0 && outDir.length > 0;

  return (
    <main className="app">
      <header className="header">
        <div className="brand">
          <div className="logo">▶</div>
          <div>
            <h1>{t.title}</h1>
            <p className="subtitle">{t.subtitle}</p>
          </div>
        </div>
        <button
          className="settings-btn"
          onClick={() => setSettingsOpen(true)}
          title={t.settings}
          aria-label={t.settings}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
        </button>
      </header>

      <div className="controls">
        <textarea
          className="url-input"
          placeholder={t.urlPlaceholder}
          value={url}
          rows={Math.min(5, Math.max(1, url.split("\n").length))}
          onChange={(e) => setUrl(e.currentTarget.value)}
          onKeyDown={(e) => {
            // Enter starts the download; Shift+Enter adds a new line.
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (canStart) startDownload();
            }
          }}
          spellCheck={false}
        />

        <div className="formats">
          {FORMAT_VALUES.map((v) => (
            <button
              key={v}
              type="button"
              className={`format-chip ${format === v ? "active" : ""}`}
              onClick={() => setFormat(v)}
            >
              {formatLabel(v, t)}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn-primary"
          onClick={startDownload}
          disabled={!canStart}
        >
          {pendingUrls.length > 1
            ? t.addDownloadN(pendingUrls.length)
            : t.addDownload}
        </button>
      </div>

      {items.length > 0 && (
        <div className="queue">
          {items.map((item) => {
            const isLive = item.liveStatus === "is_live";
            const recSecs = item.startedAt
              ? Math.max(0, Math.floor((now - item.startedAt) / 1000))
              : 0;
            const livePos =
              isLive && item.liveStart
                ? Math.max(0, Math.floor(now / 1000 - item.liveStart))
                : 0;
            // Reliable live status: elapsed recording time + broadcast length,
            // plus downloaded size/speed when yt-dlp happens to report them.
            let metaText = `🔴 ${t.recording}`;
            if (isLive) {
              if (item.startedAt) metaText += ` ${fmtElapsed(recSecs)}`;
              if (item.liveStart)
                metaText += ` · ${t.broadcastAt} ${fmtElapsed(livePos)}`;
              if (item.downloaded) metaText += ` · ${item.downloaded}`;
              if (item.speed) metaText += ` · ${item.speed}`;
            }
            return (
              <div className="dl-card" key={item.id}>
                <div className="thumb-wrap">
                  {item.thumbnail ? (
                    <img
                      className="thumb"
                      src={item.thumbnail}
                      alt=""
                      onError={(e) =>
                        (e.currentTarget.style.visibility = "hidden")
                      }
                    />
                  ) : (
                    <div className="thumb placeholder">▶</div>
                  )}
                  {item.duration && (
                    <span className="duration">{item.duration}</span>
                  )}
                </div>

                <div className="dl-info">
                  <div className="dl-title">
                    {isLive && <span className="live-badge">LIVE</span>}
                    {item.title || t.loadingTitle}
                    <span className="badge">{formatBadge(item.format, t)}</span>
                  </div>

                  {item.status === "queued" && (
                    <div className="dl-meta">⏳ {t.queuedLabel}</div>
                  )}

                  {item.status === "downloading" && (
                    <>
                      {isLive ? (
                        <div className="live-bar">
                          <div className="live-pulse" />
                        </div>
                      ) : (
                        <div className="mini-track">
                          <div
                            className="mini-fill"
                            style={{ width: `${item.percent}%` }}
                          />
                        </div>
                      )}
                      <div className="dl-meta">
                        {isLive
                          ? metaText
                          : item.speed || item.percent > 0
                          ? `${item.percent.toFixed(0)}%${
                              item.total
                                ? ` · ${item.downloaded || "0"} / ${item.total}`
                                : ""
                            }${item.speed ? ` · ${item.speed}` : ""}${
                              item.eta ? ` · ${t.eta(item.eta)}` : ""
                            }`
                          : t.preparing}
                      </div>
                      <div className="card-actions">
                        <button
                          className="card-btn stop"
                          onClick={() => stopItem(item)}
                        >
                          ⏹ {isLive ? t.stopRec : t.stop}
                        </button>
                      </div>
                    </>
                  )}

                  {item.status === "done" && (
                    <>
                      <div className="dl-meta done">
                        {item.stopped ? `⏹ ${t.stopped}` : `✅ ${t.done}`}
                        {item.size ? ` · ${item.size}` : ""}
                      </div>
                      <div className="card-actions">
                        <button
                          className="card-btn primary"
                          onClick={() => openItemFolder(item)}
                        >
                          📂 {t.openFolder}
                        </button>
                        <button
                          className="card-btn"
                          onClick={() => retryItem(item)}
                        >
                          ↻ {t.reDownload}
                        </button>
                      </div>
                    </>
                  )}

                  {item.status === "error" && (
                    <>
                      <div className="dl-meta err" title={item.error}>
                        ⚠️ {friendlyError(item.error ?? "", t)}
                      </div>
                      <div className="card-actions">
                        <button
                          className="card-btn"
                          onClick={() => retryItem(item)}
                        >
                          ↻ {t.retry}
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {item.status !== "downloading" && (
                  <button
                    className="remove-x"
                    title={t.remove}
                    onClick={() => removeItem(item.id)}
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <footer className="footer">
        <span>
          {activeCount > 0 ? t.downloading(activeCount) : t.idle}
          {queuedCount > 0 && ` · ${t.queuedCount(queuedCount)}`}
          {items.length > 0 && ` · ${t.total(items.length)}`}
        </span>
        {items.some(
          (it) => it.status === "done" || it.status === "error"
        ) && (
          <button className="link-btn" onClick={clearFinished}>
            {t.clearFinished}
          </button>
        )}
      </footer>

      {liveModal && (
        <div className="modal-overlay" onClick={cancelLiveModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <span className="modal-live">🔴 LIVE</span>
            <h2>{t.liveModalTitle}</h2>
            {liveModal.title && <p className="modal-sub">{liveModal.title}</p>}
            <p className="modal-desc">{t.liveModalDesc}</p>
            <div className="modal-options">
              <button
                className="modal-opt primary"
                onClick={() => confirmLive(false)}
              >
                <span className="modal-opt-title">{t.recordFromNow}</span>
                <span className="modal-opt-sub">{t.recordFromNowDesc}</span>
              </button>
              <button className="modal-opt" onClick={() => confirmLive(true)}>
                <span className="modal-opt-title">{t.recordFromStart}</span>
                <span className="modal-opt-sub">{t.recordFromStartDesc}</span>
              </button>
            </div>
            <button className="modal-cancel" onClick={cancelLiveModal}>
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {settingsOpen && (
        <div className="modal-overlay" onClick={() => setSettingsOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>{t.settings}</h2>
              <button
                className="modal-x"
                onClick={() => setSettingsOpen(false)}
                aria-label={t.cancel}
              >
                ✕
              </button>
            </div>
            <div className="setting-row">
              <span className="setting-label">{t.language}</span>
              <div className="lang-toggle">
                <button
                  className={lang === "ko" ? "active" : ""}
                  onClick={() => setLang("ko")}
                >
                  한국어
                </button>
                <button
                  className={lang === "en" ? "active" : ""}
                  onClick={() => setLang("en")}
                >
                  English
                </button>
              </div>
            </div>
            <div className="setting-block">
              <span className="setting-label">{t.saveLocation}</span>
              <div className="path-box">
                <span className="path-text" title={outDir}>
                  {outDir || "—"}
                </span>
                <button className="path-btn" onClick={pickFolder}>
                  {t.change}
                </button>
              </div>
            </div>
            <div className="setting-block">
              <span className="setting-label">{t.update}</span>
              <div className="path-box">
                <span className="path-text">
                  {appVersion ? t.currentVersion(appVersion) : ""}
                  {checkResult === "latest" && ` · ${t.upToDate}`}
                  {checkResult === "error" && ` · ${t.checkFailed}`}
                </span>
                <button
                  className="path-btn"
                  onClick={() => checkForUpdates(true)}
                  disabled={checking}
                >
                  {checking ? t.checking : t.checkUpdate}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {firstRun && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-folder-icon">📁</div>
            <h2>{t.welcomeTitle}</h2>
            <p className="modal-desc">{t.welcomeDesc}</p>
            <div className="path-box">
              <span className="path-text" title={outDir}>
                {outDir}
              </span>
              <button className="path-btn" onClick={pickFolder}>
                {t.browse}
              </button>
            </div>
            <button className="modal-confirm" onClick={confirmFirstRun}>
              {t.getStarted}
            </button>
          </div>
        </div>
      )}

      {updateInfo && (
        <div
          className="modal-overlay"
          onClick={() =>
            updateInfo.status === "available" && setUpdateInfo(null)
          }
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-folder-icon">🚀</div>
            <h2>{t.updateAvailable}</h2>
            <p className="modal-sub">{t.newVersion(updateInfo.version)}</p>
            {updateInfo.notes && (
              <p className="modal-desc update-notes">{updateInfo.notes}</p>
            )}

            {updateInfo.status === "available" && (
              <>
                <button className="modal-confirm" onClick={doUpdate}>
                  {t.updateNow}
                </button>
                <button
                  className="modal-cancel"
                  onClick={() => setUpdateInfo(null)}
                >
                  {t.later}
                </button>
              </>
            )}

            {updateInfo.status === "downloading" && (
              <>
                <div className="mini-track" style={{ marginTop: "16px" }}>
                  <div
                    className="mini-fill"
                    style={{ width: `${updateInfo.progress}%` }}
                  />
                </div>
                <p className="update-progress">
                  {t.downloadingUpdate} {updateInfo.progress.toFixed(0)}%
                </p>
              </>
            )}

            {updateInfo.status === "ready" && (
              <p className="update-progress">{t.restarting}</p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default App;
