const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopPet", {
  getState: () => ipcRenderer.invoke("state:get"),
  chooseMedia: (mediaType) => ipcRenderer.invoke("media:choose", mediaType),
  chooseActionVideo: (actionId) => ipcRenderer.invoke("action:choose-video", actionId),
  updateState: (patch) => ipcRenderer.send("state:update", patch),
  openSettings: () => ipcRenderer.send("settings:open"),
  showPetMenu: () => ipcRenderer.send("pet:menu"),
  say: (text) => ipcRenderer.send("pet:say", text),
  voiceDebug: (message) => ipcRenderer.send("voice:debug", {
    time: Date.now(),
    message
  }),
  transcribeVoice: (audio) => ipcRenderer.invoke("voice:transcribe", { audio }),
  playTemporaryAction: (payload) => ipcRenderer.send("voice:temporary-action", payload),
  dragStart: () => ipcRenderer.send("pet:drag-start"),
  dragMove: () => ipcRenderer.send("pet:drag-move"),
  dragEnd: () => ipcRenderer.send("pet:drag-end"),
  onStateUpdate: (callback) => ipcRenderer.on("state:update", (_event, state) => callback(state)),
  onPetSay: (callback) => ipcRenderer.on("pet:say", (_event, payload) => callback(payload)),
  onVoiceDebug: (callback) => ipcRenderer.on("voice:debug", (_event, payload) => callback(payload))
});
