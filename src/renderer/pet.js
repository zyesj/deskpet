const stage = document.getElementById("pet-stage");
const image = document.getElementById("pet-image");
const video = document.getElementById("pet-video");

let state;
let dragActive = false;
let activeVideoUrl = "";
let hovering = false;
let mediaRecorder;
let voiceStream;
let voiceChunks = [];
let recordingVoice = false;
let voiceStopTimer;

function applyState(nextState) {
  const wasVoiceEnabled = Boolean(state?.voice?.enabled);
  state = nextState;
  if (wasVoiceEnabled && !state.voice?.enabled) {
    logVoice("语音控制已关闭，释放麦克风。");
    if (recordingVoice) stopVoiceRecording();
    cleanupMediaRecorder();
    releaseVoiceStream();
  }

  const currentAction = state.actions.find((action) => action.id === state.pet.action);
  image.dataset.action = state.pet.action;
  video.dataset.action = state.pet.action;
  stage.style.setProperty("--pet-scale", state.appearance.scale);
  stage.style.setProperty("--pet-speed", `${1 / state.appearance.speed}s`);

  if (currentAction?.videoUrl) {
    video.hidden = false;
    image.hidden = true;
    video.playbackRate = state.appearance.speed;
    video.volume = Math.max(0, Math.min(1, Number(state.appearance.volume) * Number(currentAction.volume ?? 1)));
    updateVideoMute(currentAction);
    playVideo(currentAction.videoUrl);
  } else {
    activeVideoUrl = "";
    video.pause();
    video.hidden = true;
    image.hidden = false;
  }
}

function updateVideoMute(action) {
  const globalMuted = Boolean(state.appearance.videoMuted);
  const actionSound = Boolean(action.soundEnabled);
  const hoverSound = Boolean(action.hoverSoundEnabled) && hovering;
  video.muted = globalMuted ? !hoverSound : !(actionSound || hoverSound);
}

function playVideo(videoUrl) {
  const changed = activeVideoUrl !== videoUrl;
  if (changed) {
    activeVideoUrl = videoUrl;
    video.src = videoUrl;
    video.load();
  }

  const start = () => {
    video.play().catch(() => {
      // Autoplay can still be blocked for some media until the user interacts.
    });
  };

  const resetAndStart = () => {
    try {
      video.currentTime = 0;
    } catch {
      // Some formats only allow seeking after more metadata is available.
    }
    start();
  };

  if (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
    if (changed) {
      resetAndStart();
    } else {
      start();
    }
  } else {
    video.addEventListener("loadedmetadata", resetAndStart, { once: true });
    video.addEventListener("canplay", start, { once: true });
  }
}

stage.addEventListener("pointerup", () => {
  if (activeVideoUrl && video.paused) {
    video.play().catch(() => {});
  }
});

stage.addEventListener("pointerenter", () => {
  hovering = true;
  const currentAction = state?.actions.find((action) => action.id === state.pet.action);
  if (currentAction) {
    updateVideoMute(currentAction);
    if (activeVideoUrl && video.paused) {
      video.play().catch(() => {});
    }
  }
});

stage.addEventListener("pointerleave", () => {
  hovering = false;
  const currentAction = state?.actions.find((action) => action.id === state.pet.action);
  if (currentAction) {
    updateVideoMute(currentAction);
  }
});

stage.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  dragActive = true;
  stage.setPointerCapture(event.pointerId);
  window.desktopPet.dragStart();
});

stage.addEventListener("pointermove", () => {
  if (dragActive) window.desktopPet.dragMove();
});

stage.addEventListener("pointerup", () => {
  dragActive = false;
  window.desktopPet.dragEnd();
});

stage.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  window.desktopPet.showPetMenu();
});

stage.addEventListener("dblclick", () => {
  window.desktopPet.openSettings();
});

stage.addEventListener("click", () => {
  increaseIntimacy(1);
  if (activeVideoUrl && video.paused) {
    video.play().catch(() => {});
  }
});

function lineForPersonality(personality) {
  const lines = {
    cute: "我在这里陪你，小爪子也会认真营业。",
    sarcastic: "嗯，点我一下当然也算生产力。",
    quiet: "我还在，安静陪你。",
    encouraging: "小步也算前进，继续来。"
  };
  return lines[personality] || lines.encouraging;
}

window.desktopPet.getState().then(applyState);
window.desktopPet.onStateUpdate(applyState);
window.desktopPet.onPetSay(() => {});

window.addEventListener("keydown", handleVoiceKeyDown, true);
document.addEventListener("keydown", handleVoiceKeyDown, true);
window.addEventListener("keyup", handleVoiceKeyUp, true);
document.addEventListener("keyup", handleVoiceKeyUp, true);
window.addEventListener("blur", () => {
  if (recordingVoice) {
    logVoice("窗口失去焦点，自动结束录音。");
    stopVoiceRecording();
  }
});

function handleVoiceKeyDown(event) {
  if (!state?.voice?.enabled || event.repeat) return;
  if (isVoiceHoldKey(event)) {
    event.preventDefault();
    startVoiceRecording();
  }
}

function handleVoiceKeyUp(event) {
  if (!state?.voice?.enabled) return;
  if (isVoiceHoldKey(event)) {
    event.preventDefault();
    stopVoiceRecording();
  }
}

function isVoiceHoldKey(event) {
  const key = String(state?.voice?.holdKey || "v").toLowerCase();
  return event.key?.toLowerCase() === key || event.code?.toLowerCase() === `key${key}`;
}

async function startVoiceRecording() {
  if (recordingVoice) return;

  try {
    if (!voiceStream) {
      logVoice("请求麦克风权限...");
      voiceStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }

    voiceChunks = [];
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : "audio/webm";
    mediaRecorder = new MediaRecorder(voiceStream, { mimeType });
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) voiceChunks.push(event.data);
    };
    mediaRecorder.onstop = transcribeRecordedVoice;
    recordingVoice = true;
    logVoice(`开始录音，松开 ${state.voice.holdKey} 后本地识别，名字=${state.voice.wakeName}`);
    mediaRecorder.start();
    clearTimeout(voiceStopTimer);
    voiceStopTimer = window.setTimeout(() => {
      if (recordingVoice) {
        logVoice("录音超过 8 秒，自动结束。");
        stopVoiceRecording();
      }
    }, 8000);
  } catch (error) {
    recordingVoice = false;
    releaseVoiceStream();
    logVoice(`录音启动失败：${error.message}`);
  }
}

function stopVoiceRecording() {
  if (!mediaRecorder || !recordingVoice) return;
  try {
    clearTimeout(voiceStopTimer);
    logVoice("录音结束，开始本地识别...");
    if (mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    }
    releaseVoiceStream();
  } catch (error) {
    recordingVoice = false;
    cleanupMediaRecorder();
    releaseVoiceStream();
    logVoice(`停止录音失败：${error.message}`);
  }
}

async function transcribeRecordedVoice() {
  recordingVoice = false;
  if (voiceChunks.length === 0) {
    cleanupMediaRecorder();
    releaseVoiceStream();
    logVoice("没有录到音频。");
    return;
  }

  try {
    const blob = new Blob(voiceChunks, { type: mediaRecorder.mimeType || "audio/webm" });
    logVoice(`录到音频 ${(blob.size / 1024).toFixed(1)} KB，交给 Whisper...`);
    releaseVoiceStream();
    const audio = await blob.arrayBuffer();
    const result = await window.desktopPet.transcribeVoice(audio);
    if (!result.ok) {
      logVoice(`Whisper 识别失败：${result.error}`);
      return;
    }

    const heard = normalizeText(result.text);
    const wakeName = normalizeText(state.voice.wakeName);
    logVoice(`Whisper 听到：${result.text || "空"}`);
    if (heard.includes(wakeName)) {
      logVoice(`命中名字，切换动作：${state.voice.responseActionId}`);
      increaseIntimacy(3);
      playTemporaryVoiceAction();
    } else {
      logVoice(`没有命中名字：${state.voice.wakeName}`);
    }
  } catch (error) {
    logVoice(`本地识别异常：${error.message}`);
  } finally {
    voiceChunks = [];
    cleanupMediaRecorder();
    releaseVoiceStream();
    reloadAfterVoiceCleanup();
  }
}

function normalizeText(text) {
  return String(text || "")
    .replace(/\s+/g, "")
    .replace(/[，。！？、,.!?]/g, "")
    .toLowerCase();
}

function playTemporaryVoiceAction() {
  const responseActionId = state.voice.responseActionId || "wave";
  const returnActionId = state.voice.returnActionId || "idle";
  const seconds = Math.max(1, Number(state.voice.responseSeconds) || 3);

  window.desktopPet.playTemporaryAction({ responseActionId, returnActionId, seconds });
  logVoice(`回应 ${seconds} 秒后回到动作：${returnActionId}`);
}

function logVoice(message) {
  window.desktopPet.voiceDebug(message);
}

function increaseIntimacy(amount) {
  const current = Number(state?.pet?.intimacy) || 0;
  const today = new Date().toISOString().slice(0, 10);
  const currentDaily = state?.pet?.intimacyDaily?.date === today
    ? Number(state.pet.intimacyDaily.gained) || 0
    : 0;
  const allowed = Math.max(0, 5 - currentDaily);
  const gain = Math.min(amount, allowed);
  if (gain <= 0) {
    logVoice("今日亲密度已达上限 +5。");
    return;
  }

  const next = Math.max(0, Math.min(100, current + gain));
  if (next !== current) {
    window.desktopPet.updateState({
      pet: {
        intimacy: next,
        intimacyDaily: {
          date: today,
          gained: currentDaily + gain
        }
      }
    });
  }
}

function releaseVoiceStream() {
  if (!voiceStream) return;
  const tracks = voiceStream.getTracks();
  for (const track of tracks) {
    track.enabled = false;
    track.stop();
  }
  const states = tracks.map((track) => `${track.kind}:${track.readyState}`).join(", ");
  voiceStream = undefined;
  logVoice(`麦克风已释放。音轨状态：${states || "none"}`);
}

function cleanupMediaRecorder() {
  if (!mediaRecorder) return;
  mediaRecorder.ondataavailable = null;
  mediaRecorder.onstop = null;
  mediaRecorder = undefined;
}

function reloadAfterVoiceCleanup() {
  window.setTimeout(() => {
    window.location.reload();
  }, 200);
}
