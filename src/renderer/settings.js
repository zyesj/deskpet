const fields = {
  name: document.getElementById("pet-name"),
  species: document.getElementById("pet-species"),
  personality: document.getElementById("pet-personality"),
  action: document.getElementById("pet-action"),
  scale: document.getElementById("scale"),
  opacity: document.getElementById("opacity"),
  speed: document.getElementById("speed"),
  volume: document.getElementById("volume"),
  videoMuted: document.getElementById("video-muted"),
  workMinutes: document.getElementById("work-minutes"),
  workAction: document.getElementById("work-action"),
  breakMinutes: document.getElementById("break-minutes"),
  breakAction: document.getElementById("break-action"),
  waterMinutes: document.getElementById("water-minutes"),
  waterAction: document.getElementById("water-action"),
  soundEnabled: document.getElementById("sound-enabled"),
  voiceEnabled: document.getElementById("voice-enabled"),
  voiceWakeName: document.getElementById("voice-wake-name"),
  voiceHoldKey: document.getElementById("voice-hold-key"),
  voiceResponseAction: document.getElementById("voice-response-action"),
  voiceReturnAction: document.getElementById("voice-return-action"),
  voiceResponseSeconds: document.getElementById("voice-response-seconds"),
  alwaysOnTop: document.getElementById("always-on-top"),
  launchAtLogin: document.getElementById("launch-at-login")
};

const photoList = document.getElementById("photo-list");
const videoList = document.getElementById("video-list");
const actionList = document.getElementById("action-list");
const voiceDebugLog = document.getElementById("voice-debug-log");
const intimacyValue = document.getElementById("intimacy-value");
const intimacyFill = document.getElementById("intimacy-fill");
const intimacyTitle = document.getElementById("intimacy-title");
const voiceLogs = [];
let state;
let syncing = false;
let editingActionId = null;

function render(nextState) {
  if (document.activeElement?.matches("input, select, textarea")) {
    state = nextState;
    return;
  }

  syncing = true;
  state = nextState;
  fields.name.value = state.pet.name;
  fields.species.value = state.pet.species;
  fields.personality.value = state.pet.personality;
  renderIntimacy();
  renderActionOptions();
  fields.action.value = state.pet.action;
  fields.scale.value = state.appearance.scale;
  fields.opacity.value = state.appearance.opacity;
  fields.speed.value = state.appearance.speed;
  fields.volume.value = state.appearance.volume;
  fields.videoMuted.checked = state.appearance.videoMuted;
  fields.workMinutes.value = state.reminders.workMinutes;
  fields.breakMinutes.value = state.reminders.breakMinutes;
  fields.waterMinutes.value = state.reminders.waterMinutes;
  renderReminderActionOptions();
  fields.workAction.value = state.reminders.workActionId || "reminder";
  fields.breakAction.value = state.reminders.breakActionId || "sleep";
  fields.waterAction.value = state.reminders.waterActionId || "reminder";
  fields.soundEnabled.checked = state.reminders.soundEnabled;
  renderVoiceActionOptions();
  fields.voiceEnabled.checked = state.voice?.enabled || false;
  fields.voiceWakeName.value = state.voice?.wakeName || state.pet.name;
  fields.voiceHoldKey.value = state.voice?.holdKey || "v";
  fields.voiceResponseAction.value = state.voice?.responseActionId || "wave";
  fields.voiceReturnAction.value = state.voice?.returnActionId || "idle";
  fields.voiceResponseSeconds.value = state.voice?.responseSeconds || 3;
  fields.alwaysOnTop.checked = state.behavior.alwaysOnTop;
  fields.launchAtLogin.checked = state.behavior.launchAtLogin;
  renderFileList(photoList, state.media?.photos || [], "还没有上传照片");
  renderFileList(videoList, state.media?.videos || [], "还没有上传视频");
  renderActions();
  syncing = false;
}

function renderIntimacy() {
  const value = Math.max(0, Math.min(100, Number(state.pet.intimacy) || 0));
  const gained = Math.max(0, Math.min(5, Number(state.pet.intimacyDaily?.gained) || 0));
  intimacyValue.textContent = `${value}`;
  intimacyFill.style.width = `${value}%`;
  intimacyTitle.textContent = `${intimacyTitleFor(value)} · 今日 +${gained}/5`;
}

function intimacyTitleFor(value) {
  if (value >= 85) return "形影不离";
  if (value >= 65) return "很亲近";
  if (value >= 40) return "熟悉你了";
  if (value >= 20) return "愿意靠近";
  return "刚认识";
}

function renderActionOptions() {
  fields.action.replaceChildren();
  for (const action of state.actions || []) {
    const option = document.createElement("option");
    option.value = action.id;
    option.textContent = action.name;
    fields.action.append(option);
  }
}

function renderReminderActionOptions() {
  for (const select of [fields.workAction, fields.breakAction, fields.waterAction]) {
    select.replaceChildren();
    for (const action of state.actions || []) {
      const option = document.createElement("option");
      option.value = action.id;
      option.textContent = action.name;
      select.append(option);
    }
  }
}

function renderVoiceActionOptions() {
  for (const select of [fields.voiceResponseAction, fields.voiceReturnAction]) {
    select.replaceChildren();
    for (const action of state.actions || []) {
      const option = document.createElement("option");
      option.value = action.id;
      option.textContent = action.name;
      select.append(option);
    }
  }
}

function renderActions() {
  actionList.replaceChildren();

  for (const action of state.actions || []) {
    const row = document.createElement("div");
    row.className = "action-row";
    row.dataset.actionId = action.id;

    const nameLabel = document.createElement("label");
    nameLabel.textContent = "动作名字";
    const nameInput = document.createElement("input");
    nameInput.className = "action-name";
    nameInput.value = action.name;
    nameInput.dataset.actionId = action.id;
    nameInput.addEventListener("focus", () => {
      editingActionId = action.id;
    });
    nameInput.addEventListener("blur", () => {
      editingActionId = null;
      saveActionName(action.id, nameInput.value);
    });
    nameLabel.append(nameInput);

    const pathButton = document.createElement("button");
    pathButton.type = "button";
    pathButton.className = "show-action-path icon-button";
    pathButton.textContent = "i";
    pathButton.title = action.videoPath ? "查看视频路径" : "还没有绑定视频";
    pathButton.setAttribute("aria-label", pathButton.title);
    pathButton.disabled = !action.videoPath;

    const pathText = document.createElement("div");
    pathText.className = "action-path";
    pathText.hidden = true;
    pathText.textContent = action.videoPath || "";

    const identity = document.createElement("div");
    identity.className = "action-identity";
    identity.append(nameLabel, pathButton, pathText);

    const choose = document.createElement("button");
    choose.type = "button";
    choose.className = "choose-action-video";
    choose.dataset.actionId = action.id;
    choose.textContent = action.videoPath ? "更换视频" : "选择视频";

    const use = document.createElement("button");
    use.type = "button";
    use.className = "use-action";
    use.dataset.actionId = action.id;
    use.textContent = "设为当前";

    const buttons = document.createElement("div");
    buttons.className = "action-buttons";
    buttons.append(choose, use);

    const sound = document.createElement("label");
    sound.className = "check action-sound";
    const soundInput = document.createElement("input");
    soundInput.type = "checkbox";
    soundInput.className = "action-sound-enabled";
    soundInput.dataset.actionId = action.id;
    soundInput.checked = Boolean(action.soundEnabled);
    sound.append(soundInput, "开启声音");

    const hoverSound = document.createElement("label");
    hoverSound.className = "check action-sound";
    const hoverSoundInput = document.createElement("input");
    hoverSoundInput.type = "checkbox";
    hoverSoundInput.className = "action-hover-sound-enabled";
    hoverSoundInput.dataset.actionId = action.id;
    hoverSoundInput.checked = Boolean(action.hoverSoundEnabled);
    hoverSound.append(hoverSoundInput, "悬停播放声音");

    const toggles = document.createElement("div");
    toggles.className = "action-toggles";
    toggles.append(sound, hoverSound);

    const volumeLabel = document.createElement("label");
    volumeLabel.textContent = "动作音量";
    const volumeInput = document.createElement("input");
    volumeInput.type = "range";
    volumeInput.min = "0";
    volumeInput.max = "1";
    volumeInput.step = "0.05";
    volumeInput.className = "action-volume";
    volumeInput.dataset.actionId = action.id;
    volumeInput.value = action.volume ?? 1;
    volumeLabel.append(volumeInput);

    const audio = document.createElement("div");
    audio.className = "action-audio";
    audio.append(toggles, volumeLabel);

    row.append(identity, buttons, audio);

    if (action.type !== "built-in") {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "delete-action";
      remove.dataset.actionId = action.id;
      remove.textContent = "删除";
      remove.addEventListener("click", () => deleteAction(action.id));
      buttons.append(remove);
    }

    pathButton.addEventListener("click", () => {
      pathText.hidden = !pathText.hidden;
    });

    actionList.append(row);
  }
}

function renderFileList(list, files, emptyText) {
  list.replaceChildren();
  if (files.length === 0) {
    const item = document.createElement("li");
    item.className = "empty";
    item.textContent = emptyText;
    list.append(item);
    return;
  }

  for (const filePath of files) {
    const item = document.createElement("li");
    item.title = filePath;
    item.textContent = filePath.split("/").pop();
    list.append(item);
  }
}

function save() {
  if (syncing || !state) return;
  window.desktopPet.updateState({
    pet: {
      name: fields.name.value.trim() || "糯米",
      species: fields.species.value.trim() || "宠物",
      personality: fields.personality.value,
      action: fields.action.value
    },
    appearance: {
      scale: Number(fields.scale.value),
      opacity: Number(fields.opacity.value),
      speed: Number(fields.speed.value),
      volume: Number(fields.volume.value),
      videoMuted: fields.videoMuted.checked
    },
    reminders: {
      workMinutes: Number(fields.workMinutes.value),
      breakMinutes: Number(fields.breakMinutes.value),
      waterMinutes: Number(fields.waterMinutes.value),
      workActionId: fields.workAction.value,
      breakActionId: fields.breakAction.value,
      waterActionId: fields.waterAction.value,
      soundEnabled: fields.soundEnabled.checked
    },
    voice: {
      enabled: fields.voiceEnabled.checked,
      wakeName: fields.voiceWakeName.value.trim() || fields.name.value.trim() || "正好",
      holdKey: (fields.voiceHoldKey.value.trim() || "v").slice(0, 1).toLowerCase(),
      responseActionId: fields.voiceResponseAction.value,
      returnActionId: fields.voiceReturnAction.value,
      responseSeconds: Number(fields.voiceResponseSeconds.value) || 3
    },
    behavior: {
      alwaysOnTop: fields.alwaysOnTop.checked,
      launchAtLogin: fields.launchAtLogin.checked
    }
  });
}

function saveActions(actions, currentActionId = state.pet.action) {
  window.desktopPet.updateState({
    pet: {
      action: currentActionId
    },
    actions
  });
}

Object.values(fields).forEach((field) => {
  if (field.type === "text" || field.type === "number") {
    field.addEventListener("change", save);
    field.addEventListener("blur", save);
  } else {
    field.addEventListener("input", save);
    field.addEventListener("change", save);
  }
});

document.getElementById("preview-say").addEventListener("click", () => {
  const name = fields.name.value || "糯米";
  window.desktopPet.say(`${name}：该伸展一下，看看远处啦。`);
});

document.getElementById("upload-photos").addEventListener("click", async () => {
  render(await window.desktopPet.chooseMedia("photos"));
});

document.getElementById("upload-videos").addEventListener("click", async () => {
  render(await window.desktopPet.chooseMedia("videos"));
});

document.getElementById("add-action").addEventListener("click", () => {
  const id = `custom-${Date.now()}`;
  saveActions([
    ...state.actions,
    { id, name: "新动作", type: "custom", videoPath: "", soundEnabled: false, hoverSoundEnabled: false, volume: 1 }
  ], id);
});

actionList.addEventListener("input", (event) => {
  const actionId = event.target.dataset.actionId;
  if (!actionId) return;

  if (event.target.classList.contains("action-name")) {
    editingActionId = actionId;
    state = {
      ...state,
      actions: state.actions.map((action) => (
        action.id === actionId ? { ...action, name: event.target.value || "未命名动作" } : action
      ))
    };
  }

  if (event.target.classList.contains("action-volume")) {
    saveActions(state.actions.map((action) => (
      action.id === actionId ? { ...action, volume: Number(event.target.value) } : action
    )));
  }
});

function saveActionName(actionId, value) {
  saveActions(state.actions.map((action) => (
    action.id === actionId ? { ...action, name: value || "未命名动作" } : action
  )));
}

actionList.addEventListener("change", (event) => {
  const actionId = event.target.dataset.actionId;
  if (!actionId) return;

  if (event.target.classList.contains("action-sound-enabled")) {
    saveActions(state.actions.map((action) => (
      action.id === actionId ? { ...action, soundEnabled: event.target.checked } : action
    )));
  }

  if (event.target.classList.contains("action-hover-sound-enabled")) {
    saveActions(state.actions.map((action) => (
      action.id === actionId ? { ...action, hoverSoundEnabled: event.target.checked } : action
    )));
  }
});

actionList.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  const actionId = button?.dataset.actionId;
  if (!actionId) return;

  if (button.classList.contains("choose-action-video")) {
    render(await window.desktopPet.chooseActionVideo(actionId));
  }

  if (button.classList.contains("use-action")) {
    window.desktopPet.updateState({ pet: { action: actionId } });
  }

});

function deleteAction(actionId) {
  const deletedAction = state.actions.find((action) => action.id === actionId);
  const nextActions = state.actions.filter((action) => action.id !== actionId);
  const nextCurrent = state.pet.action === actionId ? "idle" : state.pet.action;
  const nextVideos = deletedAction?.videoPath
    ? (state.media?.videos || []).filter((videoPath) => videoPath !== deletedAction.videoPath)
    : state.media?.videos || [];

  window.desktopPet.updateState({
    pet: {
      action: nextCurrent
    },
    media: {
      ...state.media,
      videos: nextVideos
    },
    actions: nextActions,
    reminders: {
      ...state.reminders,
      workActionId: state.reminders.workActionId === actionId ? "reminder" : state.reminders.workActionId,
      breakActionId: state.reminders.breakActionId === actionId ? "sleep" : state.reminders.breakActionId,
      waterActionId: state.reminders.waterActionId === actionId ? "reminder" : state.reminders.waterActionId
    },
    voice: {
      ...state.voice,
      responseActionId: state.voice.responseActionId === actionId ? "wave" : state.voice.responseActionId,
      returnActionId: state.voice.returnActionId === actionId ? "idle" : state.voice.returnActionId
    }
  });
}

window.desktopPet.getState().then(render);
window.desktopPet.onStateUpdate(render);
window.desktopPet.onVoiceDebug((payload) => {
  const time = new Date(payload.time).toLocaleTimeString();
  voiceLogs.unshift(`[${time}] ${payload.message}`);
  voiceLogs.splice(20);
  voiceDebugLog.textContent = voiceLogs.join("\n");
});
