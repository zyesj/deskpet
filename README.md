# Desktop Pet Prototype

Local-first desktop pet prototype. The first runnable target is macOS, with Electron chosen so Windows support remains realistic later.

## What Works In This Prototype

- Transparent always-on-top pet window.
- Draggable pet.
- Right-click pet menu.
- Tray menu.
- Chinese settings window.
- Local photo upload path selection.
- Local action video upload path selection.
- Action switching: idle, work, sleep, wave, reminder.
- Editable pet name, species, personality, appearance, and reminder intervals.
- Work reminder that triggers a pet action and speech bubble.
- Local JSON state stored under Electron's app user data folder.

## How To Upload Pet Media

1. Run the app.
2. Double-click the pet, or choose `设置` from the tray/right-click menu.
3. In `本地素材`, click `上传照片` or `上传动作视频`.
4. Select local files from your Mac.

The prototype records local file paths only. It does not upload your files to any cloud service.

## What Comes Next

- Add pet profile creation flow.
- Add local photo and video uploads.
- Extract action frames from uploaded videos with FFmpeg.
- Let users manually name actions such as sit, walk, act cute, and sleep.
- Add local SQLite metadata storage.
- Add custom sounds and editable speech lines.
- Add packaged macOS build.

## Setup

This project includes a local Node/npm runtime under `.tools/node` and installed project dependencies under `node_modules`.

Run the prototype with:

```bash
./scripts/start-local.sh
```

For debugging in a terminal, run:

```bash
./scripts/start-debug.sh
```

Installed local tooling:
- Node.js `v24.16.0`
- npm `11.13.0`
- Electron `30.5.1`
- ffmpeg-static for future video frame extraction
- whisper.cpp under `.tools/whisper.cpp`
- Whisper `base` model under `.tools/whisper.cpp/models/ggml-base.bin`

Also installed on this Mac:
- Cursor `3.5.17` at `/Applications/Cursor.app`
- Cursor CLI at `/Users/annie/.local/bin/cursor`

If `cursor .` is not available in a new terminal, add this to your shell profile:

```bash
export PATH="$HOME/.local/bin:$PATH"
```

## Local Voice Control

The voice control flow is local-first:

1. Hold the configured key, default `v`.
2. Speak the pet name.
3. Release the key.
4. The app records locally, converts audio with `ffmpeg-static`, transcribes with local `whisper.cpp`, then triggers the configured response action when the name is detected.

Open `设置` -> `语音控制` to see the live debug log.

## Project Structure

```text
src/main/main.js              Electron main process
src/main/preload.js           Safe IPC bridge
src/renderer/pet.html         Transparent pet window
src/renderer/settings.html    Settings window
src/renderer/pet.js           Pet interactions
src/renderer/settings.js      Settings form state
src/renderer/styles.css       UI and pet animation styles
src/renderer/assets/          Prototype pet visual asset
scripts/check-project.js      Local project file check
scripts/start-local.sh        Start with the bundled local Node/npm
scripts/start-debug.sh        Start Electron directly for terminal debugging
```

## Local Check

```bash
node scripts/check-project.js
node --check src/main/main.js
node --check src/main/preload.js
node --check src/renderer/pet.js
node --check src/renderer/settings.js
```
