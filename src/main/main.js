const { app, BrowserWindow, Menu, Tray, ipcMain, screen, nativeImage, dialog } = require("electron");
const { execFile } = require("child_process");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const ffmpegPath = require("ffmpeg-static");

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

let petWindow;
let settingsWindow;
let tray;
let reminderTimers = {};
let temporaryActionTimer;
let dragStart = null;
let quitting = false;

const defaultState = {
  pet: {
    name: "糯米",
    species: "猫",
    personality: "encouraging",
    action: "idle",
    intimacy: 20,
    intimacyDaily: {
      date: "",
      gained: 0
    }
  },
  media: {
    photos: [],
    videos: []
  },
  actions: [
    { id: "idle", name: "待机", type: "built-in", videoPath: "" },
    { id: "work", name: "工作中", type: "built-in", videoPath: "" },
    { id: "sleep", name: "睡觉", type: "built-in", videoPath: "" },
    { id: "wave", name: "挥手", type: "built-in", videoPath: "" },
    { id: "reminder", name: "提醒", type: "built-in", videoPath: "" }
  ],
  appearance: {
    scale: 1,
    opacity: 1,
    speed: 1,
    volume: 0.7,
    videoMuted: true
  },
  reminders: {
    workMinutes: 25,
    breakMinutes: 50,
    waterMinutes: 60,
    standMinutes: 45,
    workActionId: "reminder",
    breakActionId: "sleep",
    waterActionId: "reminder",
    soundEnabled: true
  },
  voice: {
    enabled: false,
    wakeName: "正好",
    holdKey: "v",
    responseActionId: "wave",
    returnActionId: "idle",
    responseSeconds: 3
  },
  behavior: {
    launchAtLogin: false,
    alwaysOnTop: true
  }
};

function userDataFile() {
  return path.join(app.getPath("userData"), "desktop-pet-state.json");
}

function voiceTempDir() {
  return path.join(app.getPath("userData"), "voice-temp");
}

function appRoot() {
  return path.join(__dirname, "../..");
}

function localToolPath(...parts) {
  return path.join(appRoot(), ...parts);
}

function readState() {
  try {
    return normalizeState({ ...defaultState, ...JSON.parse(fs.readFileSync(userDataFile(), "utf8")) });
  } catch {
    return normalizeState(defaultState);
  }
}

function normalizeState(state) {
  const media = {
    ...defaultState.media,
    ...state.media
  };

  let actions = Array.isArray(state.actions) && state.actions.length > 0
    ? state.actions
    : defaultState.actions;

  for (const videoPath of media.videos || []) {
    if (!actions.some((action) => action.videoPath === videoPath)) {
      actions = [
        ...actions,
        {
          id: actionIdForVideo(videoPath),
          name: path.basename(videoPath, path.extname(videoPath)),
          type: "custom",
          videoPath
        }
      ];
    }
  }

  const knownAction = actions.some((action) => action.id === state.pet?.action);

  return {
    ...defaultState,
    ...state,
    pet: {
      ...defaultState.pet,
      ...state.pet,
      action: knownAction ? state.pet.action : "idle",
      intimacy: clampIntimacy(state.pet?.intimacy),
      intimacyDaily: normalizeIntimacyDaily(state.pet?.intimacyDaily)
    },
    media,
    appearance: {
      ...defaultState.appearance,
      ...state.appearance
    },
    reminders: {
      ...defaultState.reminders,
      ...state.reminders
    },
    voice: {
      ...defaultState.voice,
      ...state.voice
    },
    behavior: {
      ...defaultState.behavior,
      ...state.behavior
    },
    actions: actions.map((action) => ({
      id: action.id,
      name: action.name || "未命名动作",
      type: action.type || "custom",
      videoPath: action.videoPath || "",
      soundEnabled: Boolean(action.soundEnabled),
      hoverSoundEnabled: Boolean(action.hoverSoundEnabled),
      volume: Number.isFinite(Number(action.volume)) ? Number(action.volume) : 1
    }))
  };
}

function clampIntimacy(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return defaultState.pet.intimacy;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function normalizeIntimacyDaily(value) {
  const today = new Date().toISOString().slice(0, 10);
  if (!value || value.date !== today) {
    return { date: today, gained: 0 };
  }

  return {
    date: today,
    gained: Math.max(0, Math.min(5, Number(value.gained) || 0))
  };
}

function actionIdForVideo(videoPath) {
  return `video-${Buffer.from(videoPath).toString("base64url").slice(0, 18)}`;
}

function stateForRenderer(state = readState()) {
  return {
    ...state,
    actions: state.actions.map((action) => ({
      ...action,
      videoUrl: action.videoPath ? pathToFileURL(action.videoPath).toString() : ""
    }))
  };
}

function writeState(nextState) {
  fs.mkdirSync(app.getPath("userData"), { recursive: true });
  fs.writeFileSync(userDataFile(), JSON.stringify(nextState, null, 2));
}

function sendState() {
  const state = stateForRenderer();
  refreshTrayMenu();
  petWindow?.webContents.send("state:update", state);
  settingsWindow?.webContents.send("state:update", state);
}

function updateState(patch) {
  const current = readState();
  const next = {
    ...current,
    ...patch,
    pet: { ...current.pet, ...patch.pet },
    media: { ...current.media, ...patch.media },
    actions: patch.actions || current.actions,
    appearance: { ...current.appearance, ...patch.appearance },
    reminders: { ...current.reminders, ...patch.reminders },
    voice: { ...current.voice, ...patch.voice },
    behavior: { ...current.behavior, ...patch.behavior }
  };

  writeState(normalizeState(next));
  petWindow?.setAlwaysOnTop(Boolean(next.behavior.alwaysOnTop), "floating");
  petWindow?.setOpacity(Number(next.appearance.opacity));
  updateLoginItem(Boolean(next.behavior.launchAtLogin));
  scheduleReminders(next);
  sendState();
}

function updateLoginItem(openAtLogin) {
  if (!app.isPackaged) {
    return;
  }

  try {
    app.setLoginItemSettings({ openAtLogin });
  } catch (error) {
    console.warn("开机自启动暂时无法设置，已跳过。", error.message);
  }
}

function createPetWindow() {
  const primary = screen.getPrimaryDisplay().workArea;
  petWindow = new BrowserWindow({
    width: 260,
    height: 320,
    x: primary.x + primary.width - 340,
    y: primary.y + primary.height - 380,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  petWindow.loadFile(path.join(__dirname, "../renderer/pet.html"));
}

function createSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 920,
    height: 720,
    title: "桌宠设置",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  settingsWindow.loadFile(path.join(__dirname, "../renderer/settings.html"));
  settingsWindow.on("closed", () => {
    settingsWindow = undefined;
  });
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, "../../assets/tray-cat-head.svg"));
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setTitle("桌宠");
  tray.setToolTip("桌宠");
  refreshTrayMenu();
}

function refreshTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "设置", click: createSettingsWindow },
    { type: "separator" },
    ...readState().actions.map((action) => ({
      label: action.name,
      click: () => updateState({ pet: { action: action.id } })
    })),
    { type: "separator" },
    { label: "重启应用", click: restartApp },
    { label: "退出应用", click: quitApp }
  ]));
}

function showPetMenu() {
  Menu.buildFromTemplate([
    ...readState().actions.map((action) => ({
      label: action.name,
      click: () => updateState({ pet: { action: action.id } })
    })),
    { type: "separator" },
    { label: "设置", click: createSettingsWindow },
    { type: "separator" },
    { label: "重启应用", click: restartApp },
    { label: "退出应用", click: quitApp }
  ]).popup({ window: petWindow });
}

function quitApp() {
  quitting = true;
  app.quit();
}

function restartApp() {
  quitting = true;
  app.relaunch();
  app.quit();
}

function scheduleReminders(state = readState()) {
  for (const timer of Object.values(reminderTimers)) {
    clearTimeout(timer);
  }
  reminderTimers = {};

  scheduleReminder("work", state.reminders.workMinutes, state.reminders.workActionId || "reminder", `${state.pet.name}：工作太久啦，起来休息一下。`);
  scheduleReminder("break", state.reminders.breakMinutes, state.reminders.breakActionId || "sleep", `${state.pet.name}：休息时间到，先放松一下。`);
  scheduleReminder("water", state.reminders.waterMinutes, state.reminders.waterActionId || "reminder", `${state.pet.name}：喝点水吧。`);
}

function scheduleReminder(kind, minutesValue, actionId, text) {
  const minutes = Math.max(1, Number(minutesValue) || 25);
  reminderTimers[kind] = setTimeout(() => {
    updateState({ pet: { action: actionId } });
    petWindow?.webContents.send("pet:say", {
      text,
      sound: readState().reminders.soundEnabled
    });
  }, minutes * 60 * 1000);
}

ipcMain.handle("state:get", () => stateForRenderer());
ipcMain.handle("media:choose", async (_event, mediaType) => {
  const isVideo = mediaType === "videos";
  const result = await dialog.showOpenDialog(settingsWindow || petWindow, {
    title: isVideo ? "选择宠物动作视频" : "选择宠物照片",
    buttonLabel: "上传到本地素材库",
    properties: ["openFile", "multiSelections"],
    filters: [
      isVideo
        ? { name: "视频", extensions: ["mp4", "mov", "m4v", "webm"] }
        : { name: "图片", extensions: ["png", "jpg", "jpeg", "heic", "webp"] }
    ]
  });

  if (result.canceled) return readState();

  const current = readState();
  const existing = new Set(current.media?.[mediaType] || []);
  for (const filePath of result.filePaths) {
    existing.add(filePath);
  }

  updateState({
    media: {
      ...(current.media || { photos: [], videos: [] }),
      [mediaType]: Array.from(existing)
    }
  });

  return readState();
});
ipcMain.handle("action:choose-video", async (_event, actionId) => {
  const result = await dialog.showOpenDialog(settingsWindow || petWindow, {
    title: "选择这个动作对应的视频",
    buttonLabel: "绑定到动作",
    properties: ["openFile"],
    filters: [{ name: "视频", extensions: ["mp4", "mov", "m4v", "webm"] }]
  });

  if (result.canceled || result.filePaths.length === 0) return stateForRenderer();

  const current = readState();
  const actions = current.actions.map((action) => (
    action.id === actionId ? { ...action, videoPath: result.filePaths[0] } : action
  ));

  updateState({ actions, pet: { action: actionId } });
  return stateForRenderer();
});
ipcMain.handle("voice:transcribe", async (_event, payload) => {
  const dir = voiceTempDir();
  fs.mkdirSync(dir, { recursive: true });

  const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const inputPath = path.join(dir, `${id}.webm`);
  const wavPath = path.join(dir, `${id}.wav`);

  try {
    fs.writeFileSync(inputPath, Buffer.from(payload.audio));
    await runFile(ffmpegPath, [
      "-y",
      "-i", inputPath,
      "-ar", "16000",
      "-ac", "1",
      "-c:a", "pcm_s16le",
      wavPath
    ]);

    const whisperCli = localToolPath(".tools/whisper.cpp/build/bin/whisper-cli");
    const model = localToolPath(".tools/whisper.cpp/models/ggml-base.bin");
    const { stdout, stderr } = await runFile(whisperCli, [
      "-m", model,
      "-f", wavPath,
      "-l", "zh",
      "-nt",
      "-np",
      "-t", "4"
    ], whisperEnv());

    const text = parseWhisperText(stdout || stderr);
    return { ok: true, text, raw: stdout || stderr };
  } catch (error) {
    return { ok: false, error: error.message };
  } finally {
    safeUnlink(inputPath);
    safeUnlink(wavPath);
  }
});
ipcMain.on("state:update", (_event, patch) => updateState(patch));
ipcMain.on("settings:open", createSettingsWindow);
ipcMain.on("pet:menu", showPetMenu);
ipcMain.on("pet:drag-start", () => {
  dragStart = {
    cursor: screen.getCursorScreenPoint(),
    bounds: petWindow.getBounds()
  };
});
ipcMain.on("pet:drag-move", () => {
  if (!dragStart) return;
  const cursor = screen.getCursorScreenPoint();
  petWindow.setPosition(
    dragStart.bounds.x + cursor.x - dragStart.cursor.x,
    dragStart.bounds.y + cursor.y - dragStart.cursor.y
  );
});
ipcMain.on("pet:drag-end", () => {
  dragStart = null;
});
ipcMain.on("pet:say", (_event, text) => {
  petWindow?.webContents.send("pet:say", { text, sound: false });
});
ipcMain.on("voice:debug", (_event, payload) => {
  settingsWindow?.webContents.send("voice:debug", payload);
});
ipcMain.on("voice:temporary-action", (_event, payload) => {
  clearTimeout(temporaryActionTimer);
  const responseActionId = payload.responseActionId || "wave";
  const returnActionId = payload.returnActionId || "idle";
  const seconds = Math.max(1, Number(payload.seconds) || 3);

  updateState({ pet: { action: responseActionId } });
  temporaryActionTimer = setTimeout(() => {
    updateState({ pet: { action: returnActionId } });
  }, seconds * 1000);
});

function runFile(command, args, env = process.env) {
  return new Promise((resolve, reject) => {
    execFile(command, args, { env, maxBuffer: 1024 * 1024 * 10 }, (error, stdout, stderr) => {
      if (error) {
        error.message = `${error.message}\n${stderr || ""}`;
        reject(error);
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

function whisperEnv() {
  const root = appRoot();
  const libraryPaths = [
    path.join(root, ".tools/whisper.cpp/build/src"),
    path.join(root, ".tools/whisper.cpp/build/ggml/src"),
    path.join(root, ".tools/whisper.cpp/build/ggml/src/ggml-blas"),
    path.join(root, ".tools/whisper.cpp/build/ggml/src/ggml-metal")
  ];

  return {
    ...process.env,
    DYLD_LIBRARY_PATH: [
      ...libraryPaths,
      process.env.DYLD_LIBRARY_PATH || ""
    ].filter(Boolean).join(":")
  };
}

function parseWhisperText(output) {
  return output
    .split("\n")
    .map((line) => line.replace(/^\s*\[[^\]]+\]\s*/, "").trim())
    .filter((line) => line && !line.startsWith("whisper_") && !line.startsWith("main:"))
    .join("")
    .trim();
}

function safeUnlink(filePath) {
  try {
    fs.unlinkSync(filePath);
  } catch {
    // Temp file may not have been created if an earlier step failed.
  }
}

app.whenReady().then(() => {
  console.log("桌宠正在启动...");
  createPetWindow();
  createTray();
  updateState(readState());
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createPetWindow();
  });
});

app.on("window-all-closed", (event) => {
  if (!quitting) {
    event.preventDefault();
  }
});
