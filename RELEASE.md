# 릴리스 / 자동 업데이트 가이드

이 앱은 **Tauri 업데이터**로 자동 업데이트됩니다. 새 버전을 GitHub에 릴리스하면
사용자가 파일을 따로 받을 필요 없이 **앱 안에서 바로 업데이트**할 수 있습니다.

## 최초 1회 설정

1. GitHub에 **공개(public) 저장소** 생성: `Jae99-Hub/yt-downloader`
   - 다른 이름으로 만들면 두 곳을 맞춰 수정:
     - `src-tauri/tauri.conf.json` → `plugins.updater.endpoints`
     - (선택) `.github/workflows/release.yml` → `releaseName`
2. 이 프로젝트를 해당 저장소로 push.
3. 저장소 **Settings → Secrets and variables → Actions**에 시크릿 2개 추가:
   - `TAURI_SIGNING_PRIVATE_KEY` = 개인키 파일 `C:\Users\Jae\.tauri\yt-downloader.key`의 **전체 내용** (파일을 열어 그대로 복사)
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` = (빈 값 — 이 키는 비밀번호 없음)
   - ⚠️ 개인키는 절대 공개 금지. 분실하면 더 이상 업데이트에 서명할 수 없습니다.

## 새 버전 릴리스할 때마다

1. 버전을 세 곳에서 **동일하게** 올립니다:
   - `src-tauri/tauri.conf.json` → `version`
   - `src-tauri/Cargo.toml` → `version`
   - `package.json` → `version`
2. 커밋 후 `v` 태그를 push:
   ```bash
   git commit -am "v0.2.0"
   git tag v0.2.0
   git push origin main --tags
   ```
3. GitHub Actions가 자동으로 **빌드 → 서명 → 릴리스**합니다
   (설치파일 `.exe` + `latest.json` + 서명을 릴리스에 업로드).
4. 끝. 사용자 앱이 다음 실행 시(또는 설정 → 업데이트 확인 시) 새 버전을 감지해 알림을 띄웁니다.

## 동작 메모

- 자동 업데이트는 **설치된 앱**에서만 동작합니다. 개발 모드(`npm run tauri dev`)에서는 확인만 시도합니다.
- 릴리스가 **하나도 없으면** "업데이트 확인 실패"가 정상입니다 (`latest.json`이 아직 없음). 첫 릴리스 후 정상 동작합니다.
- 공개키는 `tauri.conf.json`에 포함되어 있고, **개인키로 서명된 업데이트만** 설치됩니다 (변조 방지).
- 내려받는 yt-dlp/ffmpeg 바이너리는 용량이 커서 git에 올리지 않습니다. CI(`release.yml`)가 빌드 전에 자동으로 내려받습니다.
