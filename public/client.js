const socket = io({
  path: "/socket.io"
});
let joined = false;
let currentGameCode = null;
let lastPot = 0;
let playerPositions = {};
let latestState = null;
let actionTimer = 45;
let countdownInterval = null;
let pendingRaise = 10;
let raisePanelOpen = false;
let autoRejoinPending = false;
let lastChatCount = 0;
let unreadChatCount = 0;
let knownChatMessageIds = new Set();
let currentScreen = "home";
let voiceConnected = false;
let localStream = null;
let peerConnections = new Map();
let remoteAudioEls = new Map();
let remoteAudioAnalyzers = new Map();
let remoteSpeakingState = new Map();
let pendingIceCandidates = new Map();
let voiceAudioContext = null;
let voiceSpeakingMonitorId = null;
let pushToTalkActive = false;
let lastVoiceErrorToastText = "";
let lastVoiceErrorToastAt = 0;
let lastErrorToastText = "";
let lastErrorToastAt = 0;
let currentTablePolicy = {
  voiceEnabled: false,
  textChatEnabled: true,
  voiceReady: false,
  voiceRelayReady: false,
  voiceIceServers: []
};
let tableSummaryOpen = false;

const CHAT_EMOJIS = [
  "😀", "😂", "🤣", "😊", "😍", "😎", "🤔", "😅", "😭", "😴",
  "😡", "🤯", "🥳", "🤝", "👏", "🙏", "🔥", "🎉", "💯", "💰",
  "🃏", "♠️", "♥️", "♦️", "♣️", "✅", "❌", "⚡", "🍀", "🏆"
];

const QUICK_REACTIONS = [
  {
    key: "angry",
    label: "Angry",
    emoji: "😡",
    gifUrl: "https://media.giphy.com/media/11tTNkNy1SdXGg/giphy.gif"
  },
  {
    key: "disappointed",
    label: "Disappointed",
    emoji: "😞",
    gifUrl: "https://media.giphy.com/media/OPU6wzx8JrHna/giphy.gif"
  },
  {
    key: "bluff",
    label: "Bluff",
    emoji: "🃏",
    gifUrl: "https://media.giphy.com/media/3orieUe6ejxSFxYCXe/giphy.gif"
  },
  {
    key: "lucky",
    label: "Lucky",
    emoji: "🍀",
    gifUrl: "https://media.giphy.com/media/l0ExncehJzexFpRHq/giphy.gif"
  },
  {
    key: "allin",
    label: "All In",
    emoji: "💰",
    gifUrl: "https://media.giphy.com/media/3o6Zt8zb1PjN4bYf0A/giphy.gif"
  },
  {
    key: "winner",
    label: "Winner",
    emoji: "🏆",
    gifUrl: "https://media.giphy.com/media/l3q2XhfQ8oCkm1Ts4/giphy.gif"
  },
  {
    key: "badbeat",
    label: "Bad Beat",
    emoji: "💔",
    gifUrl: "https://media.giphy.com/media/3o7TKU8RvQuomFfUUU/giphy.gif"
  },
  {
    key: "tilt",
    label: "On Tilt",
    emoji: "🤬",
    gifUrl: "https://media.giphy.com/media/26uf1EUQzKKGcIhJS/giphy.gif"
  },
  {
    key: "thinking",
    label: "Thinking",
    emoji: "🤔",
    gifUrl: "https://media.giphy.com/media/lKXEBR8m1jWso/giphy.gif"
  },
  {
    key: "fold",
    label: "Easy Fold",
    emoji: "🙅",
    gifUrl: "https://media.giphy.com/media/14uQ3cOFteDaU/giphy.gif"
  },
  {
    key: "callme",
    label: "Call Me",
    emoji: "📞",
    gifUrl: "https://media.giphy.com/media/9P8I2qKWxNm3C/giphy.gif"
  },
  {
    key: "chips",
    label: "Ship Chips",
    emoji: "🪙",
    gifUrl: "https://media.giphy.com/media/67ThRZlYBvibtdF9JH/giphy.gif"
  },
  {
    key: "dealer",
    label: "Dealer Please",
    emoji: "🛎️",
    gifUrl: "https://media.giphy.com/media/3oEjI6SIIHBdRxXI40/giphy.gif"
  },
  {
    key: "shark",
    label: "Shark Mode",
    emoji: "🦈",
    gifUrl: "https://media.giphy.com/media/1jY6Q2M8sBf4Q/giphy.gif"
  },
  {
    key: "sweat",
    label: "Sweating",
    emoji: "😰",
    gifUrl: "https://media.giphy.com/media/32mC2kXYWCsg0/giphy.gif"
  },
  {
    key: "rivered",
    label: "Rivered",
    emoji: "🌊",
    gifUrl: "https://media.giphy.com/media/3o7aD2saalBwwftBIY/giphy.gif"
  }
];

const SESSION_STORAGE_KEY = "mypokerroom.session";
const PLAYER_ID_STORAGE_KEY = "mypokerroom.playerId";
const CARD_SCALE_STORAGE_KEY = "mypokerroom.cardScale";
const CHAT_PANEL_VISIBLE_STORAGE_KEY = "mypokerroom.chatPanelVisible";
const ACTIVITY_PANEL_VISIBLE_STORAGE_KEY = "mypokerroom.activityPanelVisible";
const MY_VOICE_ENABLED_STORAGE_KEY = "mypokerroom.myVoiceEnabled";
const MY_SOUND_ENABLED_STORAGE_KEY = "mypokerroom.mySoundEnabled";
const MY_CHAT_ENABLED_STORAGE_KEY = "mypokerroom.myChatEnabled";
const SHOW_CHIPS_BREAKDOWN_STORAGE_KEY = "mypokerroom.showChipsBreakdown";
const PUSH_TO_TALK_KEY_STORAGE_KEY = "mypokerroom.pushToTalkKey";
const ALWAYS_SHOW_MY_CARDS_STORAGE_KEY = "mypokerroom.alwaysShowMyCards";
const ACTION_SOUNDS_ENABLED_STORAGE_KEY = "mypokerroom.actionSoundsEnabled";
const MIC_DEVICE_STORAGE_KEY = "mypokerroom.micDeviceId";
const SPEAKER_DEVICE_STORAGE_KEY = "mypokerroom.speakerDeviceId";
const CARD_SCALE_MIN = 0.7;
const CARD_SCALE_MAX = 1.6;
const CARD_SCALE_DEFAULT = 1;
const CARD_PACK_STYLE_STORAGE_KEY = "mypokerroom.cardPackStyle";
const CARD_PACK_THEME_STORAGE_KEY = "mypokerroom.cardPackTheme";
const CARD_PACK_STYLE_DEFAULT = "classic";
const CARD_PACK_THEME_DEFAULT = "standard";
const DEAL_STAGGER_MS = 180;
const ACTION_BADGE_MS = 3200;
let lastSoundAt = 0;
let sfxContext = null;
let sfxMasterGain = null;
const transientPlayerActions = new Map();
const transientPlayerActionTimers = new Map();
let reactionPanelOpen = false;
let activeCenterReactionEl = null;
let activeCenterReactionTimer = null;
let turnSnakeInterval = null;
let turnSnakeDeadlineAt = 0;
let turnSnakePlayerId = null;
const WIN_PROB_VALUE_MAP = {
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  "10": 10,
  "J": 11,
  "Q": 12,
  "K": 13,
  "A": 14
};
const WIN_PROB_SUITS = ["♠", "♥", "♦", "♣"];
const WIN_PROB_VALUES = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];

// Push-to-talk position storage key
const PUSH_TO_TALK_POS_KEY = "mypokerroom.pushToTalkPos";

function currentOrientation() {
  return window.innerHeight > window.innerWidth ? "portrait" : "landscape";
}

function fullPushToTalkKey() {
  return `${PUSH_TO_TALK_POS_KEY}.${currentOrientation()}`;
}

function loadPushToTalkPosition() {
  try {
    const raw = localStorage.getItem(fullPushToTalkKey());
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function savePushToTalkPosition(pos) {
  try {
    localStorage.setItem(fullPushToTalkKey(), JSON.stringify(pos));
  } catch {}
}

function resetPushToTalkPosition() {
  try { localStorage.removeItem(fullPushToTalkKey()); } catch {}
  const btn = document.getElementById("pushToTalkBtn");
  if (!btn) return;
  // clear inline positioning so CSS default (desktop placement) applies
  btn.style.left = "";
  btn.style.top = "";
  btn.style.right = "";
  btn.style.bottom = "";
}

function initPushToTalkDrag() {
  const btn = document.getElementById("pushToTalkBtn");
  if (!btn) return;

  // Ensure button uses fixed positioning when dragged
  btn.style.position = btn.style.position || "fixed";

  // Restore saved position
  const saved = loadPushToTalkPosition();
  if (saved && typeof saved.left === "number" && typeof saved.top === "number") {
    btn.style.left = `${saved.left}px`;
    btn.style.top = `${saved.top}px`;
    btn.style.right = "auto";
    btn.style.bottom = "auto";
    // remove any CSS translate that could offset inline coordinates
    btn.style.transform = "none";
  }

  // no automatic mobile repositioning; keep desktop placement by default

  let dragging = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;
  let pointerId = null;
  let dragTimer = null;

  function clamp(v, a, b) { return Math.min(Math.max(v, a), b); }

  function onPointerDown(e) {
    // allow click/hold for push-to-talk when user taps briefly
    startX = e.clientX;
    startY = e.clientY;
    pointerId = e.pointerId;
    const rect = btn.getBoundingClientRect();
    origLeft = rect.left;
    origTop = rect.top;

    // clear any css transform so inline left/top behave predictably
    btn.style.transform = "none";

    // start a short timer — if user holds or moves, enter drag mode
    dragTimer = setTimeout(() => {
      dragging = true;
      try { btn.setPointerCapture(pointerId); } catch(_){}
      btn.classList.add("dragging");
    }, 220);

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }

  function onPointerMove(e) {
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!dragging && Math.hypot(dx, dy) > 8) {
      // start dragging immediately if moved enough
      clearTimeout(dragTimer);
      dragging = true;
      try { btn.setPointerCapture(pointerId || e.pointerId); } catch(_){}
      btn.classList.add("dragging");
    }

    if (!dragging) return;

    e.preventDefault();
    const bw = btn.offsetWidth;
    const bh = btn.offsetHeight;
    const left = clamp(e.clientX - bw / 2, 8, window.innerWidth - bw - 8);
    const top = clamp(e.clientY - bh / 2, 8, window.innerHeight - bh - 8);
    btn.style.left = `${Math.round(left)}px`;
    btn.style.top = `${Math.round(top)}px`;
    btn.style.right = "auto";
    btn.style.bottom = "auto";
  }

  function onPointerUp(e) {
    clearTimeout(dragTimer);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);

    if (dragging) {
      dragging = false;
      try { btn.releasePointerCapture(pointerId || e.pointerId); } catch(_){}
      btn.classList.remove("dragging");
      // hide reset control when dragging ends
      const resetHide = document.getElementById("pushToTalkReset");
      if (resetHide) resetHide.classList.remove("visible");
      // save position
      const rect = btn.getBoundingClientRect();
      savePushToTalkPosition({ left: Math.round(rect.left), top: Math.round(rect.top) });
      // provide small visual feedback
      btn.animate([{ transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 140 });
    }
  }

  btn.addEventListener("pointerdown", onPointerDown);
  // Fallback for older/touch-only browsers: map touch events to pointer handlers
  function touchToPointer(evt, handler) {
    if (!evt || !evt.touches || evt.touches.length === 0) return;
    const t = evt.touches[0];
    handler({ clientX: t.clientX, clientY: t.clientY, pointerId: t.identifier, preventDefault: () => evt.preventDefault() });
  }

  btn.addEventListener("touchstart", (ev) => {
    // synthesize pointerdown
    if (ev.touches && ev.touches.length) {
      ev.preventDefault();
      onPointerDown({ clientX: ev.touches[0].clientX, clientY: ev.touches[0].clientY, pointerId: ev.touches[0].identifier });
    }
  }, { passive: false });

  window.addEventListener("touchmove", (ev) => {
    if (ev.touches && ev.touches.length) {
      onPointerMove({ clientX: ev.touches[0].clientX, clientY: ev.touches[0].clientY, pointerId: ev.touches[0].identifier, preventDefault: () => ev.preventDefault() });
    }
  }, { passive: false });

  window.addEventListener("touchend", (ev) => {
    onPointerUp({ pointerId: (ev.changedTouches && ev.changedTouches[0]) ? ev.changedTouches[0].identifier : null });
  });

  // create reset control
  let reset = document.getElementById("pushToTalkReset");
  if (!reset) {
    reset = document.createElement("button");
    reset.id = "pushToTalkReset";
    reset.title = "Reset position";
    reset.innerHTML = "✕";
    reset.type = "button";
    reset.className = "push-to-talk-reset";
    reset.addEventListener("click", (ev) => {
      ev.stopPropagation();
      resetPushToTalkPosition();
      reset.classList.remove("visible");
    });
    document.body.appendChild(reset);
  }

  function updateResetPosition() {
    const rect = btn.getBoundingClientRect();
    const r = document.getElementById("pushToTalkReset");
    if (!r) return;
    r.style.left = `${Math.round(rect.right - 12)}px`;
    r.style.top = `${Math.round(rect.top - 12)}px`;
  }

  const observer = new MutationObserver(() => {
    const resetEl = document.getElementById("pushToTalkReset");
    if (!resetEl) return;
    if (btn.classList.contains("dragging")) {
      resetEl.classList.add("visible");
      updateResetPosition();
    } else {
      resetEl.classList.remove("visible");
    }
  });
  observer.observe(btn, { attributes: true, attributeFilter: ["class"] });

  window.addEventListener("resize", () => updateResetPosition());
  window.addEventListener("orientationchange", () => setTimeout(() => updateResetPosition(), 120));
}

// initialize drag after DOM ready
if (document.readyState === "complete" || document.readyState === "interactive") {
  setTimeout(initPushToTalkDrag, 50);
} else {
  document.addEventListener("DOMContentLoaded", () => setTimeout(initPushToTalkDrag, 50));
}

function getPlayerId() {
  let id = localStorage.getItem(PLAYER_ID_STORAGE_KEY);
  if (!id) {
    id = `player_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
    localStorage.setItem(PLAYER_ID_STORAGE_KEY, id);
  }
  return id;
}

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveSession(data) {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(data));
}

function clearSession() {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

function clampCardScale(scale) {
  const parsed = Number(scale);
  if (!Number.isFinite(parsed)) return CARD_SCALE_DEFAULT;
  return Math.max(CARD_SCALE_MIN, Math.min(CARD_SCALE_MAX, Math.round(parsed * 10) / 10));
}

function getStoredCardScale() {
  return clampCardScale(localStorage.getItem(CARD_SCALE_STORAGE_KEY) || CARD_SCALE_DEFAULT);
}

function getStoredCardPackStyle() {
  const style = localStorage.getItem(CARD_PACK_STYLE_STORAGE_KEY) || CARD_PACK_STYLE_DEFAULT;
  return ["classic", "minimal"].includes(style) ? style : CARD_PACK_STYLE_DEFAULT;
}

function getStoredCardPackTheme() {
  const theme = localStorage.getItem(CARD_PACK_THEME_STORAGE_KEY) || CARD_PACK_THEME_DEFAULT;
  return ["standard", "dark", "vintage"].includes(theme) ? theme : CARD_PACK_THEME_DEFAULT;
}

function updateCardScaleLabel(scale) {
  const label = document.getElementById("cardScaleValue");
  if (label) {
    label.textContent = `${Math.round(scale * 100)}%`;
  }
}

function applyCardScale(scale) {
  const safeScale = clampCardScale(scale);
  document.documentElement.style.setProperty("--my-card-scale", String(safeScale));
  localStorage.setItem(CARD_SCALE_STORAGE_KEY, String(safeScale));
  updateCardScaleLabel(safeScale);
}

function adjustCardScale(delta) {
  const current = getStoredCardScale();
  applyCardScale(current + delta);
}

function openRulesPanel() {
  const overlay = document.getElementById("rulesOverlay");
  if (overlay) {
    overlay.classList.remove("hidden");
  }
}

function closeRulesPanel() {
  const overlay = document.getElementById("rulesOverlay");
  if (overlay) {
    overlay.classList.add("hidden");
  }
}

function getMyVoiceEnabled() {
  return localStorage.getItem(MY_VOICE_ENABLED_STORAGE_KEY) !== "0";
}

function getMyChatEnabled() {
  return localStorage.getItem(MY_CHAT_ENABLED_STORAGE_KEY) !== "0";
}

function getMySoundEnabled() {
  return localStorage.getItem(MY_SOUND_ENABLED_STORAGE_KEY) !== "0";
}

function getAlwaysShowMyCards() {
  return localStorage.getItem(ALWAYS_SHOW_MY_CARDS_STORAGE_KEY) === "1";
}

function getActionSoundsEnabled() {
  return localStorage.getItem(ACTION_SOUNDS_ENABLED_STORAGE_KEY) !== "0";
}

function getShowChipsBreakdown() {
  return localStorage.getItem(SHOW_CHIPS_BREAKDOWN_STORAGE_KEY) !== "0";
}

function getPushToTalkKey() {
  return localStorage.getItem(PUSH_TO_TALK_KEY_STORAGE_KEY) || "Space";
}

function setPushToTalkKey(value) {
  localStorage.setItem(PUSH_TO_TALK_KEY_STORAGE_KEY, value || "Space");
}

function getPushToTalkKeyLabel(value) {
  if (value === "KeyV") return "V";
  if (value === "Space") return "Space";
  return value;
}

function isPushToTalkActivationKey(event) {
  if (!event || typeof event.code !== "string") return false;
  return event.code === getPushToTalkKey();
}

function setShowChipsBreakdown(enabled) {
  localStorage.setItem(SHOW_CHIPS_BREAKDOWN_STORAGE_KEY, enabled ? "1" : "0");
}

function getPreferredMicDeviceId() {
  return localStorage.getItem(MIC_DEVICE_STORAGE_KEY) || "default";
}

function getPreferredSpeakerDeviceId() {
  return localStorage.getItem(SPEAKER_DEVICE_STORAGE_KEY) || "default";
}

function isChatAvailableForMe() {
  return !!currentGameCode && currentScreen !== "home" && currentTablePolicy.textChatEnabled && getMyChatEnabled();
}

function isChatPanelVisible() {
  return localStorage.getItem(CHAT_PANEL_VISIBLE_STORAGE_KEY) === "1";
}

function isActivityPanelVisible() {
  return localStorage.getItem(ACTIVITY_PANEL_VISIBLE_STORAGE_KEY) === "1";
}

function updateUnreadChatBadge() {
  const badge = document.getElementById("chatUnreadBadge");
  if (!badge) return;

  const shouldShow = isChatAvailableForMe() && !isChatPanelVisible() && unreadChatCount > 0;
  badge.classList.toggle("hidden", !shouldShow);
  badge.textContent = String(Math.min(unreadChatCount, 99));
}

function setChatPanelVisibility(visible) {
  localStorage.setItem(CHAT_PANEL_VISIBLE_STORAGE_KEY, visible ? "1" : "0");
  if (visible) {
    unreadChatCount = 0;
  }
  updateUnreadChatBadge();
  updateCommunicationUis();
}

function toggleChatPanelVisibility() {
  setChatPanelVisibility(!isChatPanelVisible());
}

function hideChatPanel() {
  if (!isChatPanelVisible()) return;
  setChatPanelVisibility(false);
}

function toggleActivityPanelVisibility() {
  localStorage.setItem(ACTIVITY_PANEL_VISIBLE_STORAGE_KEY, isActivityPanelVisible() ? "0" : "1");
  updateCommunicationUis();
}

function hideActivityPanel() {
  if (!isActivityPanelVisible()) return;
  localStorage.setItem(ACTIVITY_PANEL_VISIBLE_STORAGE_KEY, "0");
  updateCommunicationUis();
}

function setReactionPanelVisibility(visible) {
  const panel = document.getElementById("reactionPickerPanel");
  const btn = document.getElementById("reactionPanelToggleBtn");

  reactionPanelOpen = !!visible;

  if (panel) {
    panel.classList.toggle("hidden", !reactionPanelOpen);
  }

  if (btn) {
    btn.classList.toggle("active", reactionPanelOpen);
    btn.setAttribute("aria-pressed", String(reactionPanelOpen));
    btn.title = reactionPanelOpen ? "Hide quick reactions" : "Show quick reactions";
  }
}

function toggleReactionPanel() {
  if (!currentGameCode || currentScreen !== "table") return;
  setReactionPanelVisibility(!reactionPanelOpen);
}

function hideReactionPanel() {
  if (!reactionPanelOpen) return;
  setReactionPanelVisibility(false);
}

function toggleTableSummary() {
  tableSummaryOpen = !tableSummaryOpen;
  const summary = document.getElementById("tableSummary");
  if (summary) {
    summary.classList.toggle("hidden", !tableSummaryOpen);
  }
  updateCommunicationUis();
}

function updateChatPanelVisibility() {
  const chatPanel = document.getElementById("chatPanel");
  const chatPanelToggleBtn = document.getElementById("chatPanelToggleBtn");
  if (!chatPanel) return;

  const canShow = isChatAvailableForMe();
  const shouldShow = canShow && isChatPanelVisible();
  chatPanel.classList.toggle("hidden", !shouldShow);

  if (chatPanelToggleBtn) {
    chatPanelToggleBtn.classList.toggle("hidden", !canShow);
    chatPanelToggleBtn.classList.toggle("active", shouldShow);
    chatPanelToggleBtn.setAttribute("aria-pressed", String(shouldShow));
    chatPanelToggleBtn.title = shouldShow ? "Hide chat panel" : "Show chat panel";
  }

  if (shouldShow) {
    unreadChatCount = 0;
  }
  updateUnreadChatBadge();
}

function updateCommunicationUis() {
  const commBtn = document.getElementById("commSettingsBtn");
  const activityPanel = document.getElementById("activityPanel");
  const activityPanelToggleBtn = document.getElementById("activityPanelToggleBtn");
  const reactionPanelToggleBtn = document.getElementById("reactionPanelToggleBtn");
  const tableSummaryToggleBtn = document.getElementById("tableSummaryToggleBtn");
  if (commBtn) {
    commBtn.classList.toggle("hidden", !currentGameCode || currentScreen === "home");
  }

  updateChatPanelVisibility();

  const canShowActivity = !!currentGameCode && currentScreen === "table";
  const shouldShowActivity = canShowActivity && isActivityPanelVisible();
  if (activityPanel) {
    activityPanel.classList.toggle("hidden", !shouldShowActivity);
  }

  if (activityPanelToggleBtn) {
    activityPanelToggleBtn.classList.toggle("hidden", !canShowActivity);
    activityPanelToggleBtn.classList.toggle("active", shouldShowActivity);
    activityPanelToggleBtn.setAttribute("aria-pressed", String(shouldShowActivity));
    activityPanelToggleBtn.title = shouldShowActivity ? "Hide activity panel" : "Show activity panel";
  }

  const canShowReactionPanel = !!currentGameCode && currentScreen === "table";
  if (reactionPanelToggleBtn) {
    reactionPanelToggleBtn.classList.toggle("hidden", !canShowReactionPanel);
    reactionPanelToggleBtn.classList.toggle("active", reactionPanelOpen && canShowReactionPanel);
  }
  if (tableSummaryToggleBtn) {
    tableSummaryToggleBtn.classList.toggle("hidden", !canShowReactionPanel);
    tableSummaryToggleBtn.classList.toggle("active", tableSummaryOpen && canShowReactionPanel);
    tableSummaryToggleBtn.title = tableSummaryOpen ? "Hide table summary" : "Show table summary";
  }
  const leaveGameBtn = document.getElementById("leaveGameBtn");
  if (leaveGameBtn) {
    leaveGameBtn.classList.toggle("hidden", !canShowReactionPanel);
  }
  if (!canShowReactionPanel) {
    hideReactionPanel();
  }

  const myVoiceEnabled = document.getElementById("myVoiceEnabled");
  const mySoundEnabled = document.getElementById("mySoundEnabled");
  const myChatEnabled = document.getElementById("myChatEnabled");
  const alwaysShowMyCards = document.getElementById("alwaysShowMyCards");
  const actionSoundsEnabled = document.getElementById("actionSoundsEnabled");
  const micSelect = document.getElementById("micSelect");
  const speakerSelect = document.getElementById("speakerSelect");
  const voiceControlsAvailable = !!currentGameCode
    && currentTablePolicy.voiceEnabled
    && currentTablePolicy.voiceReady;

  if (myVoiceEnabled) {
    myVoiceEnabled.checked = voiceControlsAvailable && getMyVoiceEnabled();
    myVoiceEnabled.disabled = !voiceControlsAvailable;
  }

  if (mySoundEnabled) {
    mySoundEnabled.checked = voiceControlsAvailable && getMySoundEnabled();
    mySoundEnabled.disabled = !voiceControlsAvailable;
  }

  if (micSelect) micSelect.disabled = !voiceControlsAvailable;
  if (speakerSelect) speakerSelect.disabled = !voiceControlsAvailable;

  const cardPackStyleSelect = document.getElementById("cardPackStyle");
  const cardPackThemeSelect = document.getElementById("cardPackTheme");
  if (cardPackStyleSelect) {
    cardPackStyleSelect.value = getStoredCardPackStyle();
  }
  if (cardPackThemeSelect) {
    cardPackThemeSelect.value = getStoredCardPackTheme();
  }

  if (myChatEnabled) myChatEnabled.checked = getMyChatEnabled();
  if (alwaysShowMyCards) alwaysShowMyCards.checked = getAlwaysShowMyCards();
  if (actionSoundsEnabled) actionSoundsEnabled.checked = getActionSoundsEnabled();
  const showChipsBreakdown = document.getElementById("showChipsBreakdown");
  if (showChipsBreakdown) showChipsBreakdown.checked = getShowChipsBreakdown();
  const pushToTalkKeySelect = document.getElementById("pushToTalkKeySelect");
  if (pushToTalkKeySelect) {
    pushToTalkKeySelect.value = getPushToTalkKey();
    pushToTalkKeySelect.disabled = !currentTablePolicy.voiceEnabled;
  }

  const voicePolicyEnabled = !!currentTablePolicy.voiceEnabled;
  const pushToTalkBtn = document.getElementById("pushToTalkBtn");
  // Only show push-to-talk when table allows voice and the local user has voice enabled
  const showPushToTalk = !!currentGameCode && currentScreen === "table" && currentTablePolicy.voiceEnabled && getMyVoiceEnabled();
  if (pushToTalkBtn) {
    pushToTalkBtn.classList.toggle("hidden", !showPushToTalk);
    pushToTalkBtn.disabled = !voiceControlsAvailable || !getMyVoiceEnabled();
    pushToTalkBtn.classList.toggle("active", pushToTalkActive);
    pushToTalkBtn.setAttribute("aria-pressed", pushToTalkActive ? "true" : "false");
    pushToTalkBtn.title = getPushToTalkStatusText();
  }
  // hide/reset auxiliary UI when push-to-talk is not available
  const resetControl = document.getElementById("pushToTalkReset");
  if (resetControl) {
    if (!showPushToTalk) {
      resetControl.classList.remove("visible");
      resetControl.style.display = "none";
    } else {
      resetControl.style.display = "";
    }
  }

  // Keep desktop placement by default; no automatic mobile repositioning
  // No separate status/hint elements — button's title provides tooltip.

  const lobbyVoiceBadge = document.getElementById("voicePolicyBadgeLobby");

  if (lobbyVoiceBadge) {
    lobbyVoiceBadge.textContent = voicePolicyEnabled ? "Voice On" : "Voice Off";
    lobbyVoiceBadge.classList.toggle("on", voicePolicyEnabled);
    lobbyVoiceBadge.classList.toggle("off", !voicePolicyEnabled);
    lobbyVoiceBadge.title = voicePolicyEnabled
      ? "Voice chat is enabled for this table"
      : "Voice chat is disabled for this table";
  }

  const note = document.getElementById("commPolicyNote");
  if (note) {
    const voicePolicy = currentTablePolicy.voiceEnabled
      ? "enabled"
      : "disabled";
    const chatPolicy = currentTablePolicy.textChatEnabled ? "enabled" : "disabled";
    const relayNote = currentTablePolicy.voiceEnabled
      ? (currentTablePolicy.voiceRelayReady
        ? " Relay: TURN configured."
        : " Relay: STUN only (mobile/cellular may fail).")
      : "";
    note.textContent = `Table policy: Voice ${voicePolicy}. Chat ${chatPolicy}.${relayNote}`;
  }
}

async function enumerateAudioDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return;

  const micSelect = document.getElementById("micSelect");
  const speakerSelect = document.getElementById("speakerSelect");
  if (!micSelect || !speakerSelect) return;

  const devices = await navigator.mediaDevices.enumerateDevices();
  const mics = devices.filter(d => d.kind === "audioinput");
  const speakers = devices.filter(d => d.kind === "audiooutput");

  const preferredMic = getPreferredMicDeviceId();
  const preferredSpeaker = getPreferredSpeakerDeviceId();

  micSelect.innerHTML = `<option value="default">System Default</option>`;
  speakerSelect.innerHTML = `<option value="default">System Default</option>`;

  mics.forEach((d, idx) => {
    const label = d.label || `Microphone ${idx + 1}`;
    micSelect.innerHTML += `<option value="${escapeHtml(d.deviceId)}">${escapeHtml(label)}</option>`;
  });

  speakers.forEach((d, idx) => {
    const label = d.label || `Speaker ${idx + 1}`;
    speakerSelect.innerHTML += `<option value="${escapeHtml(d.deviceId)}">${escapeHtml(label)}</option>`;
  });

  micSelect.value = preferredMic;
  speakerSelect.value = preferredSpeaker;
}

function openCommSettings() {
  const overlay = document.getElementById("commSettingsOverlay");
  if (overlay) {
    overlay.classList.remove("hidden");
  }

  updateCommunicationUis();
  enumerateAudioDevices().catch(() => {});
}

function closeCommSettings() {
  const overlay = document.getElementById("commSettingsOverlay");
  if (overlay) {
    overlay.classList.add("hidden");
  }
}

function openAdminPanel() {
  const overlay = document.getElementById("adminPanelOverlay");
  if (!overlay) return;

  const state = latestState;
  if (!state) {
    showToast("No game state available.");
    return;
  }

  overlay.classList.remove("hidden");
  syncAdminPanel(state);
}

function closeAdminPanel() {
  const overlay = document.getElementById("adminPanelOverlay");
  if (overlay) {
    overlay.classList.add("hidden");
  }
}

function syncAdminPanel(state) {
  const defaultBuyInInput = document.getElementById("adminDefaultBuyIn");
  const allowRebuyCheckbox = document.getElementById("adminAllowRebuy");
  const handLimitInput = document.getElementById("adminHandLimit");
  const timeLimitInput = document.getElementById("adminTimeLimit");
  const targetPlayerSelect = document.getElementById("adminTargetPlayer");
  const resumeButton = document.querySelector(".admin-panel-actions button:nth-of-type(2)");

  if (defaultBuyInInput) defaultBuyInInput.value = String(state.tableSettings?.defaultBuyIn || 1000);
  if (allowRebuyCheckbox) allowRebuyCheckbox.checked = state.tableSettings?.allowRebuy !== false;
  if (handLimitInput) handLimitInput.value = state.tableSettings?.handLimit || "";
  if (timeLimitInput) timeLimitInput.value = state.tableSettings?.timeLimitMinutes || "";

  if (targetPlayerSelect) {
    targetPlayerSelect.innerHTML = state.players.map(p =>
      `<option value="${escapeHtml(p.playerId)}">${escapeHtml(p.name)} (${escapeHtml(p.playerId)})</option>`
    ).join("");
  }

  const pendingRequestsSection = document.getElementById("adminPendingRequests");
  if (pendingRequestsSection) {
    if (!Array.isArray(state.pendingJoinRequests) || state.pendingJoinRequests.length === 0) {
      pendingRequestsSection.innerHTML = `<div class="admin-pending-empty">No requests.</div>`;
    } else {
      pendingRequestsSection.innerHTML = state.pendingJoinRequests.map(req => {
        const typeLabel = req.type === "rejoin" ? "Rejoin" : "New player";
        return `
          <div class="admin-pending-row">
            <div class="admin-pending-meta">
              <strong>${escapeHtml(req.name)}</strong>
              <span>${escapeHtml(typeLabel)}</span>
              <span>ID: ${escapeHtml(req.playerId || "-" )}</span>
            </div>
            <div class="admin-pending-actions">
              <button class="admin-pending-btn approve" type="button" onclick="approveJoinRequest('${escapeHtml(req.requestId)}')">Approve</button>
              <button class="admin-pending-btn reject" type="button" onclick="rejectJoinRequest('${escapeHtml(req.requestId)}')">Reject</button>
            </div>
          </div>
        `;
      }).join("");
    }
  }

  if (resumeButton) {
    resumeButton.disabled = !state.paused;
  }
}

function saveBuyInRules() {
  if (!latestState) return;

  const amount = Number(document.getElementById("adminDefaultBuyIn")?.value || 0);
  const allowRebuy = !!document.getElementById("adminAllowRebuy")?.checked;
  const handLimit = Number(document.getElementById("adminHandLimit")?.value) || null;
  const timeLimit = Number(document.getElementById("adminTimeLimit")?.value) || null;
  const autoEndMinutes = Number(document.getElementById("adminAutoEndMinutes")?.value) || 1;

  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("Default buy-in must be a positive number.");
    return;
  }

  socket.emit("setBuyInRules", {
    defaultBuyIn: amount,
    allowRebuy,
    handLimit,
    timeLimitMinutes: timeLimit,
    autoEndWhenAloneMinutes: autoEndMinutes
  });
  closeAdminPanel();
}

function submitAdminAddChips() {
  if (!latestState) return;

  const playerId = document.getElementById("adminTargetPlayer")?.value;
  const amount = Number(document.getElementById("adminTopUpAmount")?.value || 0);
  const reason = String(document.getElementById("adminTopUpReason")?.value || "").trim();

  if (!playerId) {
    showToast("Select a player.");
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("Enter a valid chip amount.");
    return;
  }

  socket.emit("adminAddChips", { playerId, amount, reason });
  closeAdminPanel();
}

function onMyVoiceToggle(enabled) {
  if (!currentTablePolicy.voiceEnabled) {
    localStorage.setItem(MY_VOICE_ENABLED_STORAGE_KEY, "0");
    updateCommunicationUis();
    showToast("Voice is disabled for this table.");
    return;
  }

  localStorage.setItem(MY_VOICE_ENABLED_STORAGE_KEY, enabled ? "1" : "0");
  if (!enabled) {
    setPushToTalkActive(false);
  }
  updateCommunicationUis();
  syncVoiceConnection().catch(() => {});
}

function onMySoundToggle(enabled) {
  if (!currentTablePolicy.voiceEnabled) {
    localStorage.setItem(MY_SOUND_ENABLED_STORAGE_KEY, "0");
    updateCommunicationUis();
    showToast("Voice is disabled for this table.");
    return;
  }

  localStorage.setItem(MY_SOUND_ENABLED_STORAGE_KEY, enabled ? "1" : "0");
  applySoundPreferenceToExistingAudio();
  updateCommunicationUis();
}

function onMyChatToggle(enabled) {
  localStorage.setItem(MY_CHAT_ENABLED_STORAGE_KEY, enabled ? "1" : "0");
  updateCommunicationUis();
}

function onActionSoundsToggle(enabled) {
  localStorage.setItem(ACTION_SOUNDS_ENABLED_STORAGE_KEY, enabled ? "1" : "0");
  if (enabled) {
    ensureSfxReady();
    playSfx("check", { force: true });
  }
  updateCommunicationUis();
}

function onAlwaysShowMyCardsToggle(enabled) {
  localStorage.setItem(ALWAYS_SHOW_MY_CARDS_STORAGE_KEY, enabled ? "1" : "0");
  if (enabled) {
    stopHandPeek();
  }

  if (latestState && currentScreen === "table") {
    renderState(latestState, { skipAnimations: true, prevState: latestState });
  }
  updateCommunicationUis();
}

function onShowChipsBreakdownToggle(enabled) {
  setShowChipsBreakdown(enabled);
  if (latestState && currentScreen === "table") {
    renderState(latestState, { skipAnimations: true, prevState: latestState });
  }
  updateCommunicationUis();
}

function onCardPackStyleChange(value) {
  const style = ["classic", "minimal"].includes(value) ? value : CARD_PACK_STYLE_DEFAULT;
  localStorage.setItem(CARD_PACK_STYLE_STORAGE_KEY, style);
  if (latestState && currentScreen === "table") {
    renderState(latestState, { skipAnimations: true, prevState: latestState });
  }
}

function onCardPackThemeChange(value) {
  const theme = ["standard", "dark", "vintage"].includes(value) ? value : CARD_PACK_THEME_DEFAULT;
  localStorage.setItem(CARD_PACK_THEME_STORAGE_KEY, theme);
  if (latestState && currentScreen === "table") {
    renderState(latestState, { skipAnimations: true, prevState: latestState });
  }
}

function onMicDeviceChange(deviceId) {
  localStorage.setItem(MIC_DEVICE_STORAGE_KEY, deviceId || "default");
  if (voiceConnected) {
    reconnectVoice().catch(() => {});
  }
}

function onSpeakerDeviceChange(deviceId) {
  localStorage.setItem(SPEAKER_DEVICE_STORAGE_KEY, deviceId || "default");
  applyPreferredSpeakerToExistingAudio();
}

function applySoundPreferenceToExistingAudio() {
  const enabled = getMySoundEnabled();
  remoteAudioEls.forEach(audio => {
    audio.muted = !enabled;
  });
}

function ensureSfxReady() {
  if (sfxContext) return sfxContext;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  sfxContext = new AudioCtx();
  sfxMasterGain = sfxContext.createGain();
  sfxMasterGain.gain.value = 0.2;
  sfxMasterGain.connect(sfxContext.destination);
  return sfxContext;
}

function unlockSfxContext() {
  const ctx = ensureSfxReady();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
}

function createNoiseBuffer(ctx, durationSec = 0.08) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  return buffer;
}

function playTone(ctx, { type = "sine", freq = 440, duration = 0.08, gain = 0.08, at = 0 }) {
  const startAt = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  amp.gain.setValueAtTime(0.0001, startAt);
  amp.gain.exponentialRampToValueAtTime(gain, startAt + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  osc.connect(amp);
  amp.connect(sfxMasterGain);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.02);
}

function playNoise(ctx, { duration = 0.08, gain = 0.1, highpass = 900, at = 0 }) {
  const startAt = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = createNoiseBuffer(ctx, duration);
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = highpass;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, startAt);
  amp.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  src.connect(hp);
  hp.connect(amp);
  amp.connect(sfxMasterGain);
  src.start(startAt);
  src.stop(startAt + duration + 0.02);
}

function playSfx(kind, options = {}) {
  if (!options.force && !getActionSoundsEnabled()) return;

  const now = Date.now();
  const minGap = options.minGapMs ?? 70;
  if (!options.force && now - lastSoundAt < minGap) return;
  lastSoundAt = now;

  const ctx = ensureSfxReady();
  if (!ctx || !sfxMasterGain) return;
  if (ctx.state === "suspended") return;

  if (kind === "check") {
    playTone(ctx, { type: "triangle", freq: 640, duration: 0.05, gain: 0.05 });
    return;
  }

  if (kind === "fold") {
    playNoise(ctx, { duration: 0.12, gain: 0.05, highpass: 1200 });
    playTone(ctx, { type: "sine", freq: 220, duration: 0.1, gain: 0.03, at: 0.01 });
    return;
  }

  if (kind === "card") {
    playNoise(ctx, { duration: 0.05, gain: 0.05, highpass: 1800 });
    playNoise(ctx, { duration: 0.04, gain: 0.04, highpass: 2000, at: 0.03 });
    return;
  }

  if (kind === "chip") {
    playTone(ctx, { type: "square", freq: 980, duration: 0.04, gain: 0.04 });
    playTone(ctx, { type: "square", freq: 760, duration: 0.04, gain: 0.03, at: 0.02 });
    playNoise(ctx, { duration: 0.05, gain: 0.03, highpass: 1500 });
    return;
  }

  if (kind === "raise") {
    playSfx("chip", { force: true });
    playTone(ctx, { type: "triangle", freq: 480, duration: 0.06, gain: 0.05, at: 0.03 });
    playTone(ctx, { type: "triangle", freq: 620, duration: 0.06, gain: 0.05, at: 0.08 });
    return;
  }

  if (kind === "allin") {
    playSfx("chip", { force: true });
    playTone(ctx, { type: "sawtooth", freq: 340, duration: 0.07, gain: 0.06, at: 0.03 });
    playTone(ctx, { type: "sawtooth", freq: 510, duration: 0.08, gain: 0.06, at: 0.09 });
    playTone(ctx, { type: "sawtooth", freq: 760, duration: 0.1, gain: 0.05, at: 0.16 });
    return;
  }

  if (kind === "win") {
    playTone(ctx, { type: "triangle", freq: 523, duration: 0.12, gain: 0.05 });
    playTone(ctx, { type: "triangle", freq: 659, duration: 0.13, gain: 0.05, at: 0.11 });
    playTone(ctx, { type: "triangle", freq: 784, duration: 0.18, gain: 0.06, at: 0.24 });
    return;
  }

  if (kind === "shuffle") {
    playNoise(ctx, { duration: 0.09, gain: 0.05, highpass: 1200 });
    playNoise(ctx, { duration: 0.09, gain: 0.05, highpass: 1300, at: 0.06 });
    playNoise(ctx, { duration: 0.09, gain: 0.05, highpass: 1100, at: 0.12 });
  }
}

function playSfxFromActivityText(text) {
  const t = String(text || "").toLowerCase();
  if (!t) return;
  if (t.includes("goes all in")) {
    playSfx("allin");
    return;
  }
  if (t.includes("raises")) {
    playSfx("raise");
    return;
  }
  if (t.includes("calls") || t.includes("posts small blind") || t.includes("posts big blind")) {
    playSfx("chip");
    return;
  }
  if (t.includes("checks")) {
    playSfx("check");
    return;
  }
  if (t.includes("folds") || t.includes("timed out and folded")) {
    playSfx("fold");
  }
}

function handleGameplaySfx(prevState, nextState) {
  if (!prevState || !nextState) return;

  if (prevState.stage !== nextState.stage) {
    if (nextState.stage === "preflop") {
      playSfx("shuffle");
    }

    if (nextState.stage === "showdown") {
      playSfx("win");
    }
  }

  if ((nextState.pot || 0) > (prevState.pot || 0)) {
    playSfx("chip", { minGapMs: 30 });
  }

  const prevLog = Array.isArray(prevState.activityLog) ? prevState.activityLog : [];
  const nextLog = Array.isArray(nextState.activityLog) ? nextState.activityLog : [];
  const seen = new Set(prevLog.map(item => `${item?.createdAt || 0}:${item?.text || ""}`));
  const newlyAdded = nextLog.filter(item => !seen.has(`${item?.createdAt || 0}:${item?.text || ""}`));
  newlyAdded.forEach(item => playSfxFromActivityText(item?.text));
}

function applyPreferredSpeakerToExistingAudio() {
  const speakerDeviceId = getPreferredSpeakerDeviceId();
  if (speakerDeviceId === "default") return;

  remoteAudioEls.forEach(audio => {
    if (typeof audio.setSinkId === "function") {
      audio.setSinkId(speakerDeviceId).catch(() => {});
    }
  });
}

// -------- WebRTC P2P Voice --------
const DEFAULT_ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  {
    urls: [
      "turn:openrelay.metered.ca:80",
      "turn:openrelay.metered.ca:443",
      "turn:openrelay.metered.ca:443?transport=tcp"
    ],
    username: "openrelayproject",
    credential: "openrelayproject"
  }
];

function getEffectiveIceServers() {
  if (Array.isArray(currentTablePolicy.voiceIceServers) && currentTablePolicy.voiceIceServers.length > 0) {
    return currentTablePolicy.voiceIceServers;
  }
  return DEFAULT_ICE_SERVERS;
}

function getRtcConfig() {
  return {
    iceServers: getEffectiveIceServers(),
    iceCandidatePoolSize: 10,
    bundlePolicy: "max-bundle",
    rtcpMuxPolicy: "require",
    iceTransportPolicy: "all"
  };
}

function ensureRemoteAudioHost() {
  let host = document.getElementById("remoteAudioHost");
  if (!host) {
    host = document.createElement("div");
    host.id = "remoteAudioHost";
    host.style.display = "none";
    host.setAttribute("aria-hidden", "true");
    document.body.appendChild(host);
  }
  return host;
}

function showVoiceToastOnce(message) {
  const now = Date.now();
  if (message === lastVoiceErrorToastText && now - lastVoiceErrorToastAt < 3000) {
    return;
  }
  lastVoiceErrorToastText = message;
  lastVoiceErrorToastAt = now;
  showToast(message);
}

function shouldUseVoiceNow() {
  return !!currentGameCode
    && currentScreen === "table"
    && currentTablePolicy.voiceEnabled
    && currentTablePolicy.voiceReady
    && getMyVoiceEnabled();
}

function isSecureVoiceContext() {
  const host = String(window.location.hostname || "").toLowerCase();
  const isLocalhost = host === "localhost" || host === "127.0.0.1" || host === "::1";
  return window.isSecureContext || isLocalhost;
}

function shouldInitiateOffer(peerId) {
  if (!peerId || peerId === socket.id) return false;
  return String(socket.id) > String(peerId);
}

function maybeStartVoiceOffer(peerId) {
  if (!voiceConnected || !shouldInitiateOffer(peerId)) return;
  startVoiceOffer(peerId);
}

async function getLocalAudioStream() {
  if (localStream) {
    localStream.getAudioTracks().forEach(track => {
      track.enabled = pushToTalkActive;
    });
    return localStream;
  }

  const micDeviceId = getPreferredMicDeviceId();
  const constraints = {
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      ...(micDeviceId !== "default" ? { deviceId: { exact: micDeviceId } } : {})
    },
    video: false
  };
  localStream = await navigator.mediaDevices.getUserMedia(constraints);
  localStream.getAudioTracks().forEach(track => {
    track.enabled = pushToTalkActive;
  });
  return localStream;
}

function stopLocalAudioStream() {
  if (localStream) {
    localStream.getTracks().forEach(t => t.stop());
    localStream = null;
  }
}

function createPeerConnection(peerId) {
  if (peerConnections.has(peerId)) return peerConnections.get(peerId);

  const pc = new RTCPeerConnection(getRtcConfig());

  pc.onicecandidate = (e) => {
    if (e.candidate) {
      socket.emit("voiceIceCandidate", { to: peerId, candidate: e.candidate });
    }
  };

  pc.ontrack = (e) => {
    const stream = e.streams[0];
    const key = `${peerId}:${stream.id}`;
    const existing = remoteAudioEls.get(key);
    if (existing) {
      existing.srcObject = null;
      existing.remove();
      remoteAudioEls.delete(key);
    }

    const audioEl = document.createElement("audio");
    audioEl.srcObject = stream;
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.muted = !getMySoundEnabled();

    ensureRemoteAudioHost().appendChild(audioEl);
    audioEl.play().catch(() => {
      showVoiceToastOnce("Tap Voice again if audio is blocked on this device.");
    });

    remoteAudioEls.set(key, audioEl);
    createRemoteAudioAnalyzer(peerId, stream, key);
    applyPreferredSpeakerToExistingAudio();
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "failed") {
      console.warn(`Voice connection to ${peerId} failed, attempting ICE restart`);
      attemptIceRestart(peerId);
    } else if (pc.connectionState === "closed") {
      closePeerConnection(peerId);
    }
  };

  pc.oniceconnectionstatechange = () => {
    if (pc.iceConnectionState === "failed") {
      console.warn(`ICE connection to ${peerId} failed, attempting restart`);
      attemptIceRestart(peerId);
    } else if (pc.iceConnectionState === "disconnected") {
      // Give it a moment to recover before restart
      setTimeout(() => {
        if (pc.iceConnectionState === "disconnected") {
          attemptIceRestart(peerId);
        }
      }, 3000);
    }
  };

  peerConnections.set(peerId, pc);
  return pc;
}

function closePeerConnection(peerId) {
  const pc = peerConnections.get(peerId);
  if (pc) {
    pc.close();
    peerConnections.delete(peerId);
  }
  pendingIceCandidates.delete(peerId);
  // Remove audio elements for this peer
  for (const [key, audioEl] of remoteAudioEls) {
    if (key.startsWith(peerId + ":")) {
      audioEl.srcObject = null;
      audioEl.remove();
      remoteAudioEls.delete(key);
      removeRemoteAudioAnalyzer(key);
    }
  }
}

function closeAllPeerConnections() {
  for (const peerId of peerConnections.keys()) {
    closePeerConnection(peerId);
  }
  peerConnections.clear();
  pendingIceCandidates.clear();
  remoteAudioEls.forEach(a => { a.srcObject = null; a.remove(); });
  remoteAudioEls.clear();
  clearAllRemoteAudioAnalyzers();
}

async function attemptIceRestart(peerId) {
  const pc = peerConnections.get(peerId);
  if (!pc) return;

  try {
    const offer = await pc.createOffer({ iceRestart: true });
    await pc.setLocalDescription(offer);
    socket.emit("voiceOffer", { to: peerId, offer: pc.localDescription });
    console.log(`ICE restart offer sent to ${peerId}`);
  } catch (err) {
    console.warn(`ICE restart failed for ${peerId}:`, err);
    // If restart fails, try full reconnection
    closePeerConnection(peerId);
    setTimeout(() => {
      if (voiceConnected) maybeStartVoiceOffer(peerId);
    }, 1000);
  }
}

function queueIceCandidate(peerId, candidate) {
  if (!pendingIceCandidates.has(peerId)) {
    pendingIceCandidates.set(peerId, []);
  }
  pendingIceCandidates.get(peerId).push(candidate);
}

async function flushPendingIceCandidates(peerId) {
  const pc = peerConnections.get(peerId);
  if (!pc || !pc.remoteDescription) return;
  const queued = pendingIceCandidates.get(peerId) || [];
  if (!queued.length) return;

  for (const candidate of queued) {
    await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
  }
  pendingIceCandidates.delete(peerId);
}

async function startVoiceOffer(peerId) {
  if (!peerId || peerId === socket.id) return;

  try {
    const stream = await getLocalAudioStream();
    const pc = createPeerConnection(peerId);
    stream.getTracks().forEach(t => {
      if (!pc.getSenders().some(s => s.track === t)) {
        pc.addTrack(t, stream);
      }
    });
    // Use offerToReceiveAudio for broader browser compatibility (Safari)
    const offer = await pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: false
    });
    await pc.setLocalDescription(offer);
    socket.emit("voiceOffer", { to: peerId, offer: pc.localDescription });
  } catch (err) {
    console.warn("Voice offer failed:", err);
    showVoiceToastOnce("Voice connection failed. Retrying...");
    // Retry after short delay
    setTimeout(() => {
      if (voiceConnected && !peerConnections.has(peerId)) {
        startVoiceOffer(peerId);
      }
    }, 2000);
  }
}

async function handleVoiceOffer(from, offer) {
  try {
    const stream = await getLocalAudioStream();
    let pc = createPeerConnection(from);
    stream.getTracks().forEach(t => {
      if (!pc.getSenders().some(s => s.track === t)) {
        pc.addTrack(t, stream);
      }
    });

    // Resolve offer collision (glare) for better Safari/Android interoperability.
    if (pc.signalingState === "have-local-offer") {
      try {
        await pc.setLocalDescription({ type: "rollback" });
      } catch {
        closePeerConnection(from);
        pc = createPeerConnection(from);
        stream.getTracks().forEach(t => {
          if (!pc.getSenders().some(s => s.track === t)) {
            pc.addTrack(t, stream);
          }
        });
      }
    }

    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    await flushPendingIceCandidates(from);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    socket.emit("voiceAnswer", { to: from, answer: pc.localDescription });
  } catch (err) {
    console.warn("Voice answer failed:", err);
  }
}

async function handleVoiceAnswer(from, answer) {
  const pc = peerConnections.get(from);
  if (pc) {
    await pc.setRemoteDescription(new RTCSessionDescription(answer)).catch(() => {});
    await flushPendingIceCandidates(from);
  }
}

async function handleVoiceIceCandidate(from, candidate) {
  const pc = peerConnections.get(from);
  if (!pc || !pc.remoteDescription) {
    queueIceCandidate(from, candidate);
    return;
  }

  await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
}

async function connectVoice() {
  if (voiceConnected) return;

  if (!isSecureVoiceContext()) {
    showToast("Voice chat needs HTTPS on mobile Safari/Chrome. Open this table over HTTPS.");
    return;
  }

  try {
    await getLocalAudioStream();
    voiceConnected = true;
    const readyResponse = await new Promise(resolve => {
      socket.emit("voiceReady", (data) => resolve(data || { ok: false, peers: [] }));
    });
    if (readyResponse.ok && Array.isArray(readyResponse.peers)) {
      readyResponse.peers.forEach(({ peerId }) => {
        if (peerId) maybeStartVoiceOffer(peerId);
      });
    }
    showToast("Voice connected.");
  } catch (err) {
    const denied = err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
    showToast(denied ? "Microphone permission denied." : "Unable to start voice on this device.");
    console.warn("Mic access error:", err);
  }
}

async function disconnectVoice() {
  if (!voiceConnected) return;
  setPushToTalkActive(false);
  socket.emit("voiceLeave");
  closeAllPeerConnections();
  stopLocalAudioStream();
  voiceConnected = false;
}

async function syncVoiceConnection() {
  if (!shouldUseVoiceNow()) {
    await disconnectVoice();
    return;
  }
  if (voiceConnected) return;
  await connectVoice();
}

async function reconnectVoice() {
  await disconnectVoice();
  await syncVoiceConnection();
}

// Wire up WebRTC signaling events from server
socket.on("voicePeerJoined", ({ peerId }) => {
  if (!voiceConnected) return;
  maybeStartVoiceOffer(peerId);
});

socket.on("voiceOffer", ({ from, offer }) => {
  if (!voiceConnected) return;
  handleVoiceOffer(from, offer);
});

socket.on("voiceAnswer", ({ from, answer }) => {
  handleVoiceAnswer(from, answer);
});

socket.on("voiceIceCandidate", ({ from, candidate }) => {
  handleVoiceIceCandidate(from, candidate);
});

socket.on("voicePeerLeft", ({ peerId }) => {
  closePeerConnection(peerId);
});


function sendChatMessage() {
  const input = document.getElementById("chatInput");
  if (!input || !currentGameCode) return;
  if (!isChatAvailableForMe()) {
    showToast("Chat is currently disabled.");
    return;
  }

  const text = input.value.trim();
  if (!text) return;

  socket.emit("chatMessage", { text });
  input.value = "";
  input.focus();
}

function getQuickReactionByKey(reactionKey) {
  const key = String(reactionKey || "").trim().toLowerCase();
  return QUICK_REACTIONS.find(item => item.key === key) || null;
}

function createReactionMedia(reaction, className = "") {
  const media = document.createElement("div");
  media.className = `reaction-media ${className}`.trim();

  const img = document.createElement("img");
  img.className = "reaction-media-gif";
  img.src = reaction.gifUrl;
  img.alt = `${reaction.label} GIF`;
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";

  const fallback = document.createElement("span");
  fallback.className = "reaction-media-fallback hidden";
  fallback.textContent = reaction.emoji;

  img.addEventListener("error", () => {
    img.classList.add("hidden");
    fallback.classList.remove("hidden");
  });

  media.appendChild(img);
  media.appendChild(fallback);
  return media;
}

function sendQuickReaction(reactionKey) {
  if (!currentGameCode || currentScreen !== "table") return;
  const reaction = getQuickReactionByKey(reactionKey);
  if (!reaction) return;

  socket.emit("quickReaction", { reactionKey: reaction.key });
  hideReactionPanel();
}

function renderReactionPicker() {
  const grid = document.getElementById("reactionPickerGrid");
  if (!grid) return;

  grid.innerHTML = "";

  QUICK_REACTIONS.forEach(reaction => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "reaction-option-btn";
    btn.setAttribute("aria-label", `${reaction.label} reaction`);
    btn.title = reaction.label;

    const media = createReactionMedia(reaction, "reaction-option-media");
    const label = document.createElement("span");
    label.className = "reaction-option-label";
    label.textContent = reaction.label;

    btn.appendChild(media);
    btn.appendChild(label);
    btn.addEventListener("click", () => sendQuickReaction(reaction.key));
    grid.appendChild(btn);
  });
}

function getTableCenterScreenPoint() {
  const { cx, cy, rect } = getTableGeometry();
  if (rect) {
    return {
      x: rect.left + cx,
      y: rect.top + cy
    };
  }

  return {
    x: window.innerWidth / 2,
    y: window.innerHeight / 2
  };
}

function getPlayerScreenPoint(playerId) {
  const known = playerPositions[playerId];
  if (known) return known;

  if (playerId === socket.id) {
    return { x: window.innerWidth / 2, y: window.innerHeight - 150 };
  }

  const center = getTableCenterScreenPoint();
  return {
    x: center.x,
    y: center.y + 140
  };
}

function showCenterReaction(reaction, playerId) {
  const center = getTableCenterScreenPoint();

  if (activeCenterReactionTimer) {
    clearTimeout(activeCenterReactionTimer);
    activeCenterReactionTimer = null;
  }

  if (activeCenterReactionEl) {
    activeCenterReactionEl.remove();
    activeCenterReactionEl = null;
  }

  const wrap = document.createElement("div");
  wrap.className = "reaction-center-display";
  wrap.style.left = `${center.x}px`;
  wrap.style.top = `${center.y}px`;

  const media = createReactionMedia(reaction, "reaction-center-media");
  const actorName = latestState?.players?.find(p => p.id === playerId)?.name || "Player";
  const label = document.createElement("div");
  label.className = "reaction-center-label";
  label.textContent = `${actorName}: ${reaction.label}`;

  wrap.appendChild(media);
  wrap.appendChild(label);
  document.body.appendChild(wrap);
  activeCenterReactionEl = wrap;

  requestAnimationFrame(() => {
    wrap.classList.add("show");
  });

  activeCenterReactionTimer = setTimeout(() => {
    wrap.classList.remove("show");
    wrap.classList.add("hide");
    setTimeout(() => {
      if (activeCenterReactionEl === wrap) {
        wrap.remove();
        activeCenterReactionEl = null;
      }
    }, 280);
  }, 3000);
}

function playQuickReactionAnimation(playerId, reactionKey) {
  const reaction = getQuickReactionByKey(reactionKey);
  if (!reaction) return;

  const from = getPlayerScreenPoint(playerId);
  const to = getTableCenterScreenPoint();

  const flyer = document.createElement("div");
  flyer.className = "reaction-flyer";
  flyer.style.left = `${from.x}px`;
  flyer.style.top = `${from.y}px`;
  flyer.appendChild(createReactionMedia(reaction, "reaction-flyer-media"));
  document.body.appendChild(flyer);

  requestAnimationFrame(() => {
    flyer.classList.add("moving");
    flyer.style.left = `${to.x}px`;
    flyer.style.top = `${to.y}px`;
  });

  setTimeout(() => {
    flyer.remove();
  }, 900);

  showCenterReaction(reaction, playerId);
}

function renderActivityLog(state) {
  const panel = document.getElementById("activityPanel");
  const entries = document.getElementById("activityEntries");
  if (!panel || !entries) return;

  const logItems = (state.activityLog || []).slice(-8).reverse();

  entries.innerHTML = "";

  if (logItems.length === 0) {
    const empty = document.createElement("div");
    empty.className = "activity-empty";
    empty.textContent = "Activity will appear here as the game progresses.";
    entries.appendChild(empty);
    return;
  }

  logItems.forEach(item => {
    const row = document.createElement("div");
    row.className = "activity-item";

    const time = new Date(item.createdAt || Date.now());
    const timeText = time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    row.innerHTML = `
      <div class="activity-text">${escapeHtml(item.text || "")}</div>
      <div class="activity-time">${timeText}</div>
    `;

    entries.appendChild(row);
  });
}

function renderTableSummary(state) {
  const summary = document.getElementById("tableSummary");
  if (!summary) return;

  const totalChips = state.totalChipsInCirculation || 0;
  const totalBuyIns = state.totalBuyIns || 0;
  const totalTopUps = state.totalAdminTopUps || 0;
  const handLimit = state.tableSettings?.handLimit ? `${state.tableSettings.handLimit} hands` : "∞";
  const timeLimit = state.tableSettings?.timeLimitMinutes ? `${state.tableSettings.timeLimitMinutes} min` : "∞";

  summary.classList.toggle("hidden", !tableSummaryOpen && !state.gameEndSummary);

  if (state.gameEndSummary) {
    summary.innerHTML = `
      <div><strong>Game Ended</strong>: ${state.gameEndSummary.reason}</div>
      <div><strong>Total Chips</strong>: ${state.gameEndSummary.totalChipsCirculation}</div>
      <div><strong>Total Buy-ins</strong>: ${state.gameEndSummary.totalBuyIns}</div>
      <div><strong>Total Admin Top-ups</strong>: ${state.gameEndSummary.totalAdminTopUps}</div>
      <div><strong>Hands Played</strong>: ${state.gameEndSummary.handsPlayed}</div>
      <div><strong>Duration</strong>: ${Math.round((state.gameEndSummary.durationMs || 0) / 1000)}s</div>
    `;
  } else {
    summary.innerHTML = `
      <div><strong>Total Chips</strong>: ${totalChips}</div>
      <div><strong>Total Buy-ins</strong>: ${totalBuyIns}</div>
      <div><strong>Admin Top-ups</strong>: ${totalTopUps}</div>
      <div><strong>Hand Limit</strong>: ${handLimit}</div>
      <div><strong>Time Limit</strong>: ${timeLimit}</div>
    `;
  }
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function handleChatKeyDown(event) {
  if (event.key === "Escape") {
    hideEmojiPicker();
    return;
  }

  if (event.key === "Enter") {
    event.preventDefault();
    sendChatMessage();
  }
}

function isEmojiPickerVisible() {
  const picker = document.getElementById("emojiPicker");
  return !!picker && !picker.classList.contains("hidden");
}

function setEmojiToggleState(isOpen) {
  const toggle = document.getElementById("emojiToggleBtn");
  if (!toggle) return;
  toggle.setAttribute("aria-expanded", String(!!isOpen));
  toggle.title = isOpen ? "Close emoji picker" : "Open emoji picker";
}

function hideEmojiPicker() {
  const picker = document.getElementById("emojiPicker");
  if (!picker) return;
  picker.classList.add("hidden");
  setEmojiToggleState(false);
}

function showEmojiPicker() {
  const picker = document.getElementById("emojiPicker");
  if (!picker) return;
  picker.classList.remove("hidden");
  setEmojiToggleState(true);
}

function toggleEmojiPicker() {
  if (!isChatAvailableForMe()) {
    showToast("Chat is currently disabled.");
    return;
  }

  if (isEmojiPickerVisible()) {
    hideEmojiPicker();
  } else {
    showEmojiPicker();
    const input = document.getElementById("chatInput");
    if (input) input.focus();
  }
}

function insertEmojiIntoChatInput(emoji) {
  const input = document.getElementById("chatInput");
  if (!input) return;

  const maxLen = Number(input.maxLength) > 0 ? Number(input.maxLength) : 160;
  const value = input.value || "";
  const start = Number.isFinite(input.selectionStart) ? input.selectionStart : value.length;
  const end = Number.isFinite(input.selectionEnd) ? input.selectionEnd : value.length;

  const before = value.slice(0, start);
  const after = value.slice(end);
  let next = `${before}${emoji}${after}`;

  if (next.length > maxLen) {
    const available = maxLen - (before.length + after.length);
    if (available <= 0) return;
    next = `${before}${emoji.slice(0, available)}${after}`;
  }

  input.value = next;
  const caret = Math.min(next.length, before.length + emoji.length);
  input.setSelectionRange(caret, caret);
  input.focus();
}

function renderEmojiPicker() {
  const picker = document.getElementById("emojiPicker");
  if (!picker) return;

  picker.innerHTML = "";

  CHAT_EMOJIS.forEach(emoji => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "emoji-option-btn";
    btn.textContent = emoji;
    btn.setAttribute("aria-label", `Insert ${emoji}`);
    btn.addEventListener("click", () => insertEmojiIntoChatInput(emoji));
    picker.appendChild(btn);
  });
}

function getCurrentPlayerName() {
  return String(document.getElementById("playerName")?.value || "").trim();
}

function primeInputsFromSession() {
  const session = loadSession();
  if (!session) return;

  const nameInput = document.getElementById("playerName");
  const codeInput = document.getElementById("joinCodeInput");
  if (nameInput && session.name) nameInput.value = session.name;
  if (codeInput && session.code) codeInput.value = session.code;
}

function tryAutoRejoin(force = false) {
  const session = loadSession();
  if (!session?.code || !session?.name) return;
  if (currentGameCode && !force) return;

  autoRejoinPending = true;

  socket.emit("joinGame", {
    code: session.code,
    name: session.name,
    playerId: getPlayerId()
  });
}

primeInputsFromSession();
applyCardScale(getStoredCardScale());
renderEmojiPicker();
renderReactionPicker();

const TOAST_CONFIG = {
  displayMs: 6000,
  fadeOutMs: 280
};

// ------------------ JOIN ------------------
function createGame() {
  unlockSfxContext();
  const name = getCurrentPlayerName();
  if (!name) { alert("Enter your name first."); return; }
  socket.emit("createGame", { name, playerId: getPlayerId() });
}

function joinGame() {
  unlockSfxContext();
  const name = getCurrentPlayerName();
  const code = document.getElementById("joinCodeInput").value.trim();
  if (!name) { alert("Enter your name first."); return; }
  if (!code) { alert("Enter a game code."); return; }
  socket.emit("joinGame", { code, name, playerId: getPlayerId() });
}

function approveJoinRequest(requestId) {
  // Optimistically remove request from local UI while server processes it
  try {
    if (latestState && Array.isArray(latestState.pendingJoinRequests)) {
      latestState.pendingJoinRequests = latestState.pendingJoinRequests.filter(r => r.requestId !== requestId);
      syncAdminPanel(latestState);
    }
  } catch (e) {}
  socket.emit("approveJoinRequest", { requestId });
}

function rejectJoinRequest(requestId) {
  // Optimistically remove request from local UI while server processes it
  try {
    if (latestState && Array.isArray(latestState.pendingJoinRequests)) {
      latestState.pendingJoinRequests = latestState.pendingJoinRequests.filter(r => r.requestId !== requestId);
      syncAdminPanel(latestState);
    }
  } catch (e) {}
  socket.emit("rejectJoinRequest", { requestId });
}

function copyCode() {
  if (currentGameCode) {
    navigator.clipboard.writeText(currentGameCode)
      .then(() => showToast("Game code copied!"))
      .catch(() => showToast("Code: " + currentGameCode));
  }
}

function leaveGame() {
  if (!currentGameCode) return;

  const isMidGame = latestState?.stage && latestState.stage !== "waiting" && latestState.stage !== "ended";
  if (isMidGame) {
    const confirmed = window.confirm(
      "You're currently in an active game. Are you sure you want to leave? This will remove you from the game."
    );
    if (!confirmed) return;
  }

  clearSession();
  socket.emit("leave");
}

function syncJoinUi(isJoined) {
  const leaveBtns = document.querySelectorAll(".leave-btn");
  leaveBtns.forEach(btn => { btn.disabled = !isJoined; });
}

function setRaisePanelOpen(open) {
  raisePanelOpen = !!open;
  const panel = document.getElementById("raisePanel");
  const submitRaiseBtn = document.getElementById("submitRaiseBtn");
  const toggleBtn = document.getElementById("raiseBtn");

  if (panel) {
    panel.classList.toggle("hidden", !raisePanelOpen);
  }

  if (submitRaiseBtn) {
    submitRaiseBtn.disabled = !raisePanelOpen;
  }

  if (toggleBtn) {
    toggleBtn.textContent = raisePanelOpen ? "Close Raise" : "Raise";
  }

  if (raisePanelOpen) {
    const input = document.getElementById("raiseAmount");
    if (input) input.focus();
  }
}

function toggleRaisePanel() {
  if (!latestState) return;

  const me = latestState.players.find(p => p.id === socket.id);
  if (!me || me.folded) return;

  const { minRaise, maxRaise } = getRaiseBounds(latestState);
  const canRaise = maxRaise >= minRaise;
  const canAllIn = me.chips > 0;
  if (!canRaise && !canAllIn) return;

  setRaisePanelOpen(!raisePanelOpen);
}

// ------------------ START ------------------
function start() {
  unlockSfxContext();

  if (!latestState) return;
  const me = latestState.players.find(p => p.id === socket.id);
  const isHost = !!me && !!latestState.hostPlayerId && me.playerId === latestState.hostPlayerId;
  const canStart = isHost || !!latestState.tableSettings?.allowAnyPlayerStart;
  if (!canStart) {
    showToast("Only the room admin can start right now.");
    return;
  }

  const timerInput = document.getElementById("actionTimer");
  const allowAnyPlayerStart = !!document.getElementById("allowAnyPlayerStart")?.checked;
  actionTimer = Math.max(10, Math.min(120, Number(timerInput?.value) || 45));
  socket.emit("start", {
    sb: Number(document.getElementById("sb").value) || 10,
    bb: Number(document.getElementById("bb").value) || 20,
    actionTimer,
    defaultBuyIn: Number(document.getElementById("defaultBuyIn")?.value) || 1000,
    allowRebuy: !!document.getElementById("allowRebuy")?.checked,
    handLimit: Number(document.getElementById("handLimit")?.value) || null,
    timeLimitMinutes: Number(document.getElementById("timeLimit")?.value) || null,
    voiceEnabled: !!document.getElementById("enableTableVoice")?.checked,
    textChatEnabled: !!document.getElementById("enableTableChat")?.checked,
    allowAnyPlayerStart
  });
}

function onAllowAnyPlayerStartToggle(enabled) {
  if (!latestState) return;

  const me = latestState.players.find(p => p.id === socket.id);
  const isHost = !!me && !!latestState.hostPlayerId && me.playerId === latestState.hostPlayerId;
  if (!isHost || latestState.stage !== "waiting") {
    const checkbox = document.getElementById("allowAnyPlayerStart");
    if (checkbox) {
      checkbox.checked = !!latestState.tableSettings?.allowAnyPlayerStart;
    }
    return;
  }

  socket.emit("setAllowAnyPlayerStart", { enabled: !!enabled });
}

function onLobbyTablePolicyChange() {
  if (!latestState) return;

  const me = latestState.players.find(p => p.id === socket.id);
  const isHost = !!me && !!latestState.hostPlayerId && me.playerId === latestState.hostPlayerId;
  if (!isHost || latestState.stage !== "waiting") {
    const voiceCheckbox = document.getElementById("enableTableVoice");
    const chatCheckbox = document.getElementById("enableTableChat");
    if (voiceCheckbox) voiceCheckbox.checked = !!latestState.tableSettings?.voiceEnabled;
    if (chatCheckbox) chatCheckbox.checked = latestState.tableSettings?.textChatEnabled !== false;
    return;
  }

  socket.emit("setLobbyTablePolicy", {
    voiceEnabled: !!document.getElementById("enableTableVoice")?.checked,
    textChatEnabled: !!document.getElementById("enableTableChat")?.checked
  });
}

function openAddChipsPrompt() {
  if (!latestState) return;

  const me = latestState.players.find(p => p.id === socket.id);
  if (!me || me.playerId !== latestState.hostPlayerId) {
    showToast("Only the table admin can add chips.");
    return;
  }

  const playerTarget = prompt(`Enter player name or ID to add chips to:\n${latestState.players.map(p => `${p.name} (${p.playerId})`).join("\n")}`);
  if (!playerTarget) return;

  const amount = Number(prompt("Enter chip amount to add:"));
  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("Invalid chip amount.");
    return;
  }
  const reason = prompt("Optional reason for this top-up:") || "";

  const targetId = playerTarget.trim();
  const match = latestState.players.find(p => p.playerId === targetId || p.name.toLowerCase() === targetId.toLowerCase());
  if (!match) {
    showToast("Could not find that player.");
    return;
  }

  socket.emit("adminAddChips", { playerId: match.playerId, amount, reason });
}

function endGamePrompt() {
  if (!latestState) return;
  const reason = prompt("Reason for ending the game:") || "Admin ended the game.";
  socket.emit("endGame", { reason });
}

function resumeGameRequest() {
  if (!latestState) return;
  socket.emit("resumeGame");
}

// ------------------ COUNTDOWN ------------------
function startCountdown(seconds) {
  stopCountdown();
  let remaining = seconds;

  const timerEl = document.getElementById("countdownTimer");
  if (timerEl) timerEl.textContent = `⏱ ${remaining}s`;

  countdownInterval = setInterval(() => {
    remaining--;
    if (timerEl) timerEl.textContent = `⏱ ${remaining}s`;

    if (remaining <= 0) {
      stopCountdown();
      socket.emit("timeout");
    }
  }, 1000);
}

function stopCountdown() {
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
  const timerEl = document.getElementById("countdownTimer");
  if (timerEl) timerEl.textContent = "";
}

function compareTiebreak(a = [], b = []) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] || 0;
    const bv = b[i] || 0;
    if (av > bv) return 1;
    if (av < bv) return -1;
  }
  return 0;
}

function straightHighFromValues(vals) {
  if (!vals || vals.length < 5) return 0;
  const unique = [...new Set(vals)].sort((a, b) => a - b);
  if (unique.includes(14)) unique.unshift(1);

  let run = 1;
  let best = 0;
  for (let i = 1; i < unique.length; i++) {
    if (unique[i] === unique[i - 1] + 1) {
      run += 1;
      if (run >= 5) best = unique[i];
    } else if (unique[i] !== unique[i - 1]) {
      run = 1;
    }
  }
  return best;
}

function evaluateSevenCards(cards) {
  const values = cards
    .map(c => WIN_PROB_VALUE_MAP[c.value])
    .filter(v => Number.isFinite(v))
    .sort((a, b) => b - a);

  const counts = {};
  values.forEach(v => {
    counts[v] = (counts[v] || 0) + 1;
  });

  const suitToValues = {};
  cards.forEach(c => {
    const v = WIN_PROB_VALUE_MAP[c.value];
    if (!Number.isFinite(v)) return;
    if (!suitToValues[c.suit]) suitToValues[c.suit] = [];
    suitToValues[c.suit].push(v);
  });

  Object.keys(suitToValues).forEach(s => {
    suitToValues[s].sort((a, b) => b - a);
  });

  let bestFlushValues = null;
  let straightFlushHigh = 0;
  Object.values(suitToValues).forEach(suitedVals => {
    if (suitedVals.length < 5) return;
    const flushTop5 = suitedVals.slice(0, 5);
    if (!bestFlushValues || compareTiebreak(flushTop5, bestFlushValues) > 0) {
      bestFlushValues = flushTop5;
    }
    const sfHigh = straightHighFromValues(suitedVals);
    if (sfHigh > straightFlushHigh) straightFlushHigh = sfHigh;
  });

  if (straightFlushHigh > 0) {
    return { category: 8, tiebreak: [straightFlushHigh] };
  }

  const groups = Object.keys(counts)
    .map(v => ({ value: Number(v), count: counts[v] }))
    .sort((a, b) => (b.count !== a.count ? b.count - a.count : b.value - a.value));

  const quads = groups.filter(g => g.count === 4).map(g => g.value).sort((a, b) => b - a);
  const trips = groups.filter(g => g.count === 3).map(g => g.value).sort((a, b) => b - a);
  const pairs = groups.filter(g => g.count === 2).map(g => g.value).sort((a, b) => b - a);

  if (quads.length > 0) {
    const quad = quads[0];
    const kicker = values.find(v => v !== quad) || 0;
    return { category: 7, tiebreak: [quad, kicker] };
  }

  if (trips.length > 0 && (trips.length > 1 || pairs.length > 0)) {
    const trip = trips[0];
    const pair = trips.length > 1 ? trips[1] : pairs[0];
    return { category: 6, tiebreak: [trip, pair] };
  }

  if (bestFlushValues) {
    return { category: 5, tiebreak: bestFlushValues };
  }

  const straight = straightHighFromValues(values);
  if (straight > 0) {
    return { category: 4, tiebreak: [straight] };
  }

  if (trips.length > 0) {
    const trip = trips[0];
    const kickers = values.filter(v => v !== trip).slice(0, 2);
    return { category: 3, tiebreak: [trip, ...kickers] };
  }

  if (pairs.length >= 2) {
    const highPair = pairs[0];
    const lowPair = pairs[1];
    const kicker = values.find(v => v !== highPair && v !== lowPair) || 0;
    return { category: 2, tiebreak: [highPair, lowPair, kicker] };
  }

  if (pairs.length === 1) {
    const pair = pairs[0];
    const kickers = values.filter(v => v !== pair).slice(0, 3);
    return { category: 1, tiebreak: [pair, ...kickers] };
  }

  return { category: 0, tiebreak: values.slice(0, 5) };
}

function compareEvaluatedHands(a, b) {
  if (a.category > b.category) return 1;
  if (a.category < b.category) return -1;
  return compareTiebreak(a.tiebreak, b.tiebreak);
}

function cardKey(card) {
  return `${card.value}${card.suit}`;
}

function buildWinProbDeck(excludedKeys) {
  const deck = [];
  WIN_PROB_SUITS.forEach(suit => {
    WIN_PROB_VALUES.forEach(value => {
      const c = { suit, value };
      if (!excludedKeys.has(cardKey(c))) {
        deck.push(c);
      }
    });
  });
  return deck;
}

function drawRandomCards(pool, count) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    drawn.push(pool[idx]);
    pool[idx] = pool[pool.length - 1];
    pool.pop();
  }
  return drawn;
}

function getWinProbSamples(state, contendersCount) {
  const stage = state?.stage;
  let samples = 700;
  if (stage === "flop") samples = 550;
  if (stage === "turn") samples = 420;
  if (stage === "river") samples = 320;
  if (contendersCount >= 5) samples = Math.max(260, Math.floor(samples * 0.75));
  return samples;
}

function estimateVisibleWinProbability(state, me) {
  if (!state || !me || me.folded || !Array.isArray(me.hand) || me.hand.length < 2) {
    return null;
  }

  const contenders = state.players.filter(p => !p.folded && Array.isArray(p.hand) && p.hand.length >= 2);
  if (!contenders.some(p => p.id === me.id)) return null;
  if (contenders.length <= 1) return 100;

  const board = Array.isArray(state.community) ? state.community.slice(0, 5) : [];
  const boardMissing = Math.max(0, 5 - board.length);

  const knownOpponentHands = [];
  let unknownOpponentCount = 0;
  contenders.forEach(p => {
    if (p.id === me.id) return;
    const hasVisibleHoleCards = state.stage === "showdown" && !!p.showdownRevealed;
    if (hasVisibleHoleCards) {
      knownOpponentHands.push(p.hand.slice(0, 2));
    } else {
      unknownOpponentCount += 1;
    }
  });

  const usedKeys = new Set();
  const registerCards = (cards) => {
    cards.forEach(c => {
      if (!c || !c.value || !c.suit) return;
      usedKeys.add(cardKey(c));
    });
  };
  registerCards(me.hand.slice(0, 2));
  registerCards(board);
  knownOpponentHands.forEach(cards => registerCards(cards));

  const deck = buildWinProbDeck(usedKeys);
  const cardsNeeded = unknownOpponentCount * 2 + boardMissing;
  if (deck.length < cardsNeeded) return null;

  const exactOutcome = boardMissing === 0 && unknownOpponentCount === 0;
  const samples = exactOutcome ? 1 : getWinProbSamples(state, contenders.length);
  let equity = 0;

  for (let i = 0; i < samples; i++) {
    const pool = deck.slice();
    const simulatedUnknownHands = [];
    for (let j = 0; j < unknownOpponentCount; j++) {
      simulatedUnknownHands.push(drawRandomCards(pool, 2));
    }

    const simBoard = boardMissing > 0 ? board.concat(drawRandomCards(pool, boardMissing)) : board;
    const myScore = evaluateSevenCards([...me.hand.slice(0, 2), ...simBoard]);

    let bestScore = myScore;
    let winnerCount = 1;
    let iAmBest = true;

    const allOpponentHands = knownOpponentHands.concat(simulatedUnknownHands);
    allOpponentHands.forEach(oppHand => {
      const oppScore = evaluateSevenCards([...oppHand, ...simBoard]);
      const cmp = compareEvaluatedHands(oppScore, bestScore);
      if (cmp > 0) {
        bestScore = oppScore;
        winnerCount = 1;
        iAmBest = false;
      } else if (cmp === 0) {
        winnerCount += 1;
      }
    });

    if (iAmBest) {
      equity += 1 / winnerCount;
    }
  }

  const pct = (equity / samples) * 100;
  return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
}

function stopTurnSnakeProgress() {
  if (turnSnakeInterval) {
    clearInterval(turnSnakeInterval);
    turnSnakeInterval = null;
  }
  turnSnakeDeadlineAt = 0;
  turnSnakePlayerId = null;

  document.querySelectorAll(".player .name, #handMeta").forEach(el => {
    el.style.setProperty("--turn-progress", "0");
    el.classList.remove("turn-progress-active");
  });
}

function getTurnSnakeProgress(state) {
  const totalMs = Math.max(1000, Number(state?.actionTimer || actionTimer || 45) * 1000);
  if (!turnSnakeDeadlineAt) return 0;

  const remaining = Math.max(0, turnSnakeDeadlineAt - Date.now());
  return Math.max(0, Math.min(1, remaining / totalMs));
}

function renderTurnSnakeProgress(state) {
  if (!state || !turnSnakePlayerId) return;

  const progress = getTurnSnakeProgress(state);
  const activeNames = document.querySelectorAll(".player .name.turn-progress-active");
  activeNames.forEach(el => {
    el.style.setProperty("--turn-progress", String(progress));
    el.classList.add("turn-progress-active");
  });

  const handMeta = document.getElementById("handMeta");
  if (handMeta && handMeta.classList.contains("turn-progress-active")) {
    handMeta.style.setProperty("--turn-progress", String(progress));
  }
}

function syncTurnSnake(state, prevState, isMyTurn) {
  if (!state || state.stage === "waiting") {
    stopTurnSnakeProgress();
    return;
  }

  const activePlayer = state.players[state.currentPlayer];
  const activePlayerId = activePlayer?.id || null;

  if (!activePlayerId) {
    stopTurnSnakeProgress();
    return;
  }

  const stageChanged = state.stage !== prevState?.stage;
  const playerChanged = activePlayerId !== turnSnakePlayerId;
  if (stageChanged || playerChanged || !turnSnakeDeadlineAt) {
    turnSnakePlayerId = activePlayerId;
    turnSnakeDeadlineAt = Date.now() + (Math.max(1, Number(state.actionTimer || actionTimer || 45)) * 1000);
  }

  const handMeta = document.getElementById("handMeta");
  if (handMeta) {
    handMeta.classList.toggle("turn-progress-active", isMyTurn);
    if (!isMyTurn) {
      handMeta.style.setProperty("--turn-progress", "0");
    }
  }

  if (!turnSnakeInterval) {
    turnSnakeInterval = setInterval(() => {
      if (!latestState || currentScreen !== "table") return;
      renderTurnSnakeProgress(latestState);
    }, 120);
  }

  renderTurnSnakeProgress(state);
}

// ------------------ ACTIONS ------------------
function act(type) {
  unlockSfxContext();
  socket.emit("action", { type });
}

function getRaiseBounds(state) {
  const me = state.players.find(p => p.id === socket.id);
  if (!me) {
    return { toCall: 0, minRaise: 1, maxRaise: 0 };
  }

  const toCall = Math.max(0, state.currentBet - me.bet);
  const minRaise = Math.max(1, Number(state.minRaiseSize) || 1);
  const maxRaise = Math.max(0, me.chips - toCall);
  return { toCall, minRaise, maxRaise };
}

function clampRaiseValue(state, value) {
  const { minRaise, maxRaise } = getRaiseBounds(state);
  if (maxRaise <= 0) return 0;

  const parsed = Math.floor(Number(value) || minRaise);
  return Math.min(Math.max(parsed, minRaise), Math.max(minRaise, maxRaise));
}

function syncRaiseInput(value) {
  const input = document.getElementById("raiseAmount");
  if (input) input.value = String(Math.max(1, Math.floor(Number(value) || 1)));
}

function handleRaiseAmountInput() {
  if (!latestState) return;
  const input = document.getElementById("raiseAmount");
  if (!input) return;

  const rawValue = Number(input.value);
  if (!Number.isFinite(rawValue)) return;

  pendingRaise = clampRaiseValue(latestState, rawValue);
  syncRaiseInput(pendingRaise);
}

function setRaisePreset(kind) {
  if (!latestState) return;
  const { minRaise, maxRaise } = getRaiseBounds(latestState);
  if (maxRaise <= 0) return;

  let value = minRaise;
  if (kind === "half") {
    value = Math.max(minRaise, Math.round((latestState.pot || 0) / 2));
  } else if (kind === "pot") {
    value = Math.max(minRaise, Math.round(latestState.pot || 0));
  }

  pendingRaise = clampRaiseValue(latestState, value);
  syncRaiseInput(pendingRaise);
}

function submitRaise() {
  unlockSfxContext();
  if (!latestState) return;
  const amount = clampRaiseValue(latestState, document.getElementById("raiseAmount")?.value);
  if (amount <= 0) return;

  socket.emit("action", {
    type: "raise",
    amount
  });
}

function allIn() {
  unlockSfxContext();
  socket.emit("action", { type: "allin" });
}

function revealMyHand() {
  socket.emit("revealHand");
}

// ------------------ CARD RENDER ------------------
function createCard(card, hidden = false) {
  const div = document.createElement("div");

  if (hidden) {
    div.className = "card back";
    return div;
  }

  const color = (card.suit === "♥" || card.suit === "♦") ? "red" : "black";
  const rank = card.value;
  const suit = card.suit;
  const packStyle = getStoredCardPackStyle();
  const packTheme = getStoredCardPackTheme();

  div.className = `card ${color} card-style-${packStyle} theme-${packTheme}`;

  const pipSlots = {
    topCenter: { x: 50, y: 22 },
    upperCenter: { x: 50, y: 36 },
    center: { x: 50, y: 50 },
    lowerCenter: { x: 50, y: 64 },
    bottomCenter: { x: 50, y: 78 },
    topLeft: { x: 27, y: 22 },
    topRight: { x: 73, y: 22 },
    midLeft: { x: 27, y: 50 },
    midRight: { x: 73, y: 50 },
    bottomLeft: { x: 27, y: 78 },
    bottomRight: { x: 73, y: 78 }
  };

  const pipLayout = {
    A: ["center"],
    "2": ["topCenter", "bottomCenter"],
    "3": ["topCenter", "center", "bottomCenter"],
    "4": ["topLeft", "topRight", "bottomLeft", "bottomRight"],
    "5": ["topLeft", "topRight", "center", "bottomLeft", "bottomRight"],
    "6": ["topLeft", "topRight", "midLeft", "midRight", "bottomLeft", "bottomRight"],
    "7": ["topLeft", "topRight", "topCenter", "midLeft", "midRight", "bottomLeft", "bottomRight"],
    "8": ["topLeft", "topRight", "topCenter", "midLeft", "midRight", "bottomLeft", "bottomRight", "bottomCenter"],
    "9": ["topLeft", "topRight", "topCenter", "midLeft", "midRight", "center", "bottomLeft", "bottomRight", "bottomCenter"],
    "10": ["topLeft", "topRight", "topCenter", "upperCenter", "midLeft", "midRight", "lowerCenter", "bottomLeft", "bottomRight", "bottomCenter"]
  };

  let centerMarkup = "";

  const isMinimalStyle = packStyle === "minimal";
  if (isMinimalStyle || ["J", "Q", "K"].includes(rank)) {
    const centerClass = isMinimalStyle ? "card-center" : "face-symbol";
    centerMarkup = `<div class="${centerClass}">${rank}${suit}</div>`;
  } else {
    const layout = pipLayout[rank] || ["center"];
    centerMarkup = `
      <div class="card-face">
        ${layout.map(slotName => {
          const slot = pipSlots[slotName];
          return `<span class="pip" style="left:${slot.x}%; top:${slot.y}%">${suit}</span>`;
        }).join("")}
      </div>
    `;
  }

  div.innerHTML = `
    <div class="card-top">${rank}${suit}</div>
    ${centerMarkup}
    <div class="card-bottom" style="transform: rotate(180deg)">
      ${rank}${suit}
    </div>
  `;

  return div;
}

function renderCards(container, cards, hidden = false, options = {}) {
  if (!container) return;
  const {
    dealFromCount = cards.length,
    skipAnimations = false,
    dealStaggerMs = DEAL_STAGGER_MS,
    playDealSound = false
  } = options;

  container.innerHTML = "";

  cards.forEach((card, i) => {
    const el = createCard(card, hidden);
    const isNewlyDealt = !skipAnimations && i >= Math.max(0, dealFromCount);
    if (isNewlyDealt) {
      el.classList.add("deal-animate");
      const delayMs = (i - Math.max(0, dealFromCount)) * dealStaggerMs;
      el.style.animationDelay = `${delayMs}ms`;

      if (playDealSound) {
        setTimeout(() => {
          playSfx("card", { minGapMs: 10 });
        }, delayMs);
      }
    } else {
      el.style.transform = "translateY(0)";
      el.style.opacity = "1";
    }

    container.appendChild(el);
  });
}

// ------------------ PEEKABLE HAND ------------------
let handPeeking = false;

function renderPeekableHand(container, cards, options = {}) {
  if (!container) return;
  const {
    dealFromCount = cards.length,
    skipAnimations = false,
    dealStaggerMs = DEAL_STAGGER_MS,
    playDealSound = false,
    peekable = true
  } = options;

  container.innerHTML = "";
  container.classList.toggle("peekable", peekable);
  container.classList.toggle("peeking", !peekable || (peekable && handPeeking));

  cards.forEach((card, i) => {
    const wrapper = document.createElement("div");
    wrapper.className = "peek-card-wrapper";

    const frontEl = createCard(card, false);
    frontEl.classList.add("peek-front");

    const backEl = createCard(card, true);
    backEl.classList.add("peek-back");

    wrapper.appendChild(frontEl);
    wrapper.appendChild(backEl);

    const isNewlyDealt = !skipAnimations && i >= Math.max(0, dealFromCount);
    if (isNewlyDealt) {
      wrapper.classList.add("deal-animate");
      const delayMs = (i - Math.max(0, dealFromCount)) * dealStaggerMs;
      wrapper.style.animationDelay = `${delayMs}ms`;

      if (playDealSound) {
        setTimeout(() => {
          playSfx("card", { minGapMs: 10 });
        }, delayMs);
      }
    }

    container.appendChild(wrapper);
  });
}

function startHandPeek() {
  if (handPeeking) return;
  handPeeking = true;
  const handDiv = document.getElementById("hand");
  if (handDiv && handDiv.classList.contains("peekable")) {
    handDiv.classList.add("peeking");
  }
}

function stopHandPeek() {
  if (!handPeeking) return;
  handPeeking = false;
  const handDiv = document.getElementById("hand");
  if (handDiv) {
    handDiv.classList.remove("peeking");
  }
}

(function initPeekListeners() {
  const getHand = () => document.getElementById("hand");

  document.addEventListener("mousedown", (e) => {
    const hand = getHand();
    if (hand && hand.classList.contains("peekable") && hand.contains(e.target)) {
      e.preventDefault();
      startHandPeek();
    }
  });

  document.addEventListener("mouseup", () => stopHandPeek());
  document.addEventListener("mouseleave", () => stopHandPeek());

  document.addEventListener("touchstart", (e) => {
    const hand = getHand();
    if (hand && hand.classList.contains("peekable") && hand.contains(e.target)) {
      e.preventDefault();
      startHandPeek();
    }
  }, { passive: false });

  document.addEventListener("touchend", () => stopHandPeek());
  document.addEventListener("touchcancel", () => stopHandPeek());

  document.addEventListener("contextmenu", (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    if (target.closest(".card, .player .cards, .community-cards, #hand.cards, .peek-card-wrapper")) {
      e.preventDefault();
    }
  });
})();

function isUserTyping(event) {
  const target = event?.target;
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName.toUpperCase();
  return tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT" || target.isContentEditable;
}

function getVoiceAudioContext() {
  if (!voiceAudioContext) {
    voiceAudioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  return voiceAudioContext;
}

function createRemoteAudioAnalyzer(peerId, stream, key) {
  try {
    const audioContext = getVoiceAudioContext();
    if (audioContext.state === "suspended") {
      audioContext.resume().catch(() => {});
    }
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    const source = audioContext.createMediaStreamSource(stream);
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    remoteAudioAnalyzers.set(key, { analyser, peerId, data });
    if (!voiceSpeakingMonitorId) {
      voiceSpeakingMonitorId = requestAnimationFrame(monitorRemoteSpeaking);
    }
  } catch (err) {
    // Audio analysis is optional; continue without remote speaking detection.
  }
}

function removeRemoteAudioAnalyzer(key) {
  remoteAudioAnalyzers.delete(key);
  remoteSpeakingState.delete(key);
  if (remoteAudioAnalyzers.size === 0 && voiceSpeakingMonitorId) {
    cancelAnimationFrame(voiceSpeakingMonitorId);
    voiceSpeakingMonitorId = null;
  }
}

function clearAllRemoteAudioAnalyzers() {
  remoteAudioAnalyzers.clear();
  remoteSpeakingState.clear();
  if (voiceSpeakingMonitorId) {
    cancelAnimationFrame(voiceSpeakingMonitorId);
    voiceSpeakingMonitorId = null;
  }
}

function monitorRemoteSpeaking() {
  for (const [key, { analyser, peerId, data }] of remoteAudioAnalyzers) {
    analyser.getByteTimeDomainData(data);
    let max = 0;
    for (let i = 0; i < data.length; i += 1) {
      max = Math.max(max, Math.abs(data[i] - 128) / 128);
    }
    const speaking = max > 0.06;
    const previous = remoteSpeakingState.get(key);
    if (speaking !== previous) {
      remoteSpeakingState.set(key, speaking);
      setPlayerSpeaking(peerId, speaking);
    }
  }
  voiceSpeakingMonitorId = requestAnimationFrame(monitorRemoteSpeaking);
}

function setPlayerSpeaking(playerId, speaking) {
  const playerDiv = document.querySelector(`.player[data-player-id="${playerId}"]`);
  if (playerDiv) {
    playerDiv.classList.toggle("speaking", !!speaking);
  }
}

function getPushToTalkStatusText() {
  if (!currentTablePolicy.voiceEnabled) return "Voice disabled by table.";
  if (!getMyVoiceEnabled()) return "Voice disabled.";
  if (pushToTalkActive) return "Speaking via Push-to-Talk.";
  return `Voice enabled. Hold ${getPushToTalkKeyLabel(getPushToTalkKey())} to speak.`;
}

function getPushToTalkHintText() {
  if (!currentTablePolicy.voiceEnabled) return "Voice disabled";
  if (!getMyVoiceEnabled()) return "Voice muted";
  if (pushToTalkActive) return "Speaking";
  return `Hold ${getPushToTalkKeyLabel(getPushToTalkKey())} to speak`;
}

function updatePushToTalkUi() {
  const pushBtn = document.getElementById("pushToTalkBtn");
  const voiceControlsAvailable = !!currentGameCode && currentTablePolicy.voiceEnabled && currentTablePolicy.voiceReady;
  if (pushBtn) {
    pushBtn.classList.toggle("active", pushToTalkActive);
    pushBtn.disabled = !voiceControlsAvailable || !getMyVoiceEnabled();
    pushBtn.setAttribute("aria-pressed", pushToTalkActive ? "true" : "false");
    pushBtn.title = getPushToTalkStatusText();
  }
  // No separate status/hint elements; button title used as tooltip.
}

function setPushToTalkActive(active) {
  const shouldActivate = !!active && currentTablePolicy.voiceEnabled && getMyVoiceEnabled() && currentScreen === "table";
  if (pushToTalkActive === shouldActivate) return;
  pushToTalkActive = shouldActivate;
  if (localStream) {
    localStream.getAudioTracks().forEach(track => {
      track.enabled = pushToTalkActive;
    });
  }
  if (pushToTalkActive) {
    syncVoiceConnection().catch(() => {});
    getVoiceAudioContext().resume().catch(() => {});
  }
  setPlayerSpeaking(socket.id, pushToTalkActive);
  updatePushToTalkUi();
}

function handlePushToTalkButtonDown(event) {
  if (event) event.preventDefault();
  setPushToTalkActive(true);
}

function handlePushToTalkButtonUp() {
  setPushToTalkActive(false);
}

function handlePushToTalkKeyDown(event) {
  if (!isPushToTalkActivationKey(event)) return;
  if (event.repeat) return;
  if (isUserTyping(event)) return;
  handlePushToTalkButtonDown(event);
}

function handlePushToTalkKeyUp(event) {
  if (!isPushToTalkActivationKey(event)) return;
  if (isUserTyping(event)) return;
  handlePushToTalkButtonUp();
}

function onPushToTalkKeyChange(value) {
  setPushToTalkKey(value);
  updatePushToTalkUi();
}

(function initPushToTalkListeners() {
  const bindPushBtn = () => {
    const pushBtn = document.getElementById("pushToTalkBtn");
    if (!pushBtn) return;

    pushBtn.addEventListener("mousedown", handlePushToTalkButtonDown);
    pushBtn.addEventListener("mouseup", handlePushToTalkButtonUp);
    pushBtn.addEventListener("mouseleave", handlePushToTalkButtonUp);
    pushBtn.addEventListener("touchstart", (e) => { e.preventDefault(); handlePushToTalkButtonDown(e); }, { passive: false });
    pushBtn.addEventListener("touchend", handlePushToTalkButtonUp);
    pushBtn.addEventListener("touchcancel", handlePushToTalkButtonUp);
  };

  bindPushBtn();
  document.addEventListener("DOMContentLoaded", bindPushBtn);
  document.addEventListener("keydown", handlePushToTalkKeyDown);
  document.addEventListener("keyup", handlePushToTalkKeyUp);
  window.addEventListener("blur", () => setPushToTalkActive(false));
})();

function showToast(message, options = {}) {
  const displayMs = Number(options.displayMs) || TOAST_CONFIG.displayMs;
  const fadeOutMs = Number(options.fadeOutMs) || TOAST_CONFIG.fadeOutMs;

  let container = document.getElementById("toastContainer");

  if (!container) {
    container = document.createElement("div");
    container.id = "toastContainer";
    document.body.appendChild(container);
  }

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("hide");
    setTimeout(() => toast.remove(), fadeOutMs);
  }, displayMs);
}

function rolePins(role) {
  if (!role) return "";

  const map = {
    D: '<span class="pin dealer">D</span>',
    SB: '<span class="pin sb">SB</span>',
    BB: '<span class="pin bb">BB</span>'
  };

  return map[role] || "";
}

function clearTransientPlayerActions() {
  transientPlayerActionTimers.forEach(timer => clearTimeout(timer));
  transientPlayerActionTimers.clear();
  transientPlayerActions.clear();
}

function setTransientPlayerAction(playerId, text) {
  if (!playerId || !text) return;

  transientPlayerActions.set(playerId, {
    text,
    expiresAt: Date.now() + ACTION_BADGE_MS
  });

  const prevTimer = transientPlayerActionTimers.get(playerId);
  if (prevTimer) clearTimeout(prevTimer);

  const timer = setTimeout(() => {
    transientPlayerActions.delete(playerId);
    transientPlayerActionTimers.delete(playerId);
  }, ACTION_BADGE_MS + 40);

  transientPlayerActionTimers.set(playerId, timer);
}

function getTransientPlayerActionText(playerId) {
  const action = transientPlayerActions.get(playerId);
  if (!action) return "";

  if (action.expiresAt <= Date.now()) {
    transientPlayerActions.delete(playerId);
    const timer = transientPlayerActionTimers.get(playerId);
    if (timer) clearTimeout(timer);
    transientPlayerActionTimers.delete(playerId);
    return "";
  }

  return action.text;
}

function normalizeActionBadgeText(rawMessage) {
  const msg = String(rawMessage || "").trim().replace(/\.$/, "");
  if (!msg) return "";

  if (/timed out and folded/i.test(msg)) return "Timeout Fold";
  if (/^folds/i.test(msg)) return "Fold";
  if (/^checks/i.test(msg)) return "Check";
  if (/^calls\s+\d+/i.test(msg)) return msg.replace(/^calls\s+/i, "Call ");
  if (/^raises to\s+\d+/i.test(msg)) return msg.replace(/^raises to\s+/i, "Raise ");
  if (/^goes all in for\s+\d+/i.test(msg)) return msg.replace(/^goes all in for\s+/i, "All-in ");
  if (/^posts small blind\s+\d+/i.test(msg)) return msg.replace(/^posts small blind\s+/i, "SB ");
  if (/^posts big blind\s+\d+/i.test(msg)) return msg.replace(/^posts big blind\s+/i, "BB ");
  if (/^reveals their cards/i.test(msg)) return "Reveal";
  if (/^wins\b|^win\b/i.test(msg)) return "Win";
  return "";
}

function extractPlayerActionFromActivity(entry, players) {
  const text = String(entry?.text || "").trim();
  if (!text || !Array.isArray(players) || players.length === 0) return null;

  const sortedPlayers = [...players].sort((a, b) => (b.name?.length || 0) - (a.name?.length || 0));

  for (const p of sortedPlayers) {
    const name = String(p.name || "");
    if (!name) continue;

    if (text.startsWith(`${name} `)) {
      const afterName = text.slice(name.length + 1).replace(/ at [a-z]+\.$/i, "").trim();
      const badgeText = normalizeActionBadgeText(afterName);
      if (!badgeText) return null;
      return { playerId: p.id, text: badgeText };
    }
  }

  return null;
}

function updatePlayerActionBadgesFromActivity(prevState, nextState) {
  if (!prevState || !nextState) return;

  const prevItems = Array.isArray(prevState.activityLog) ? prevState.activityLog : [];
  const nextItems = Array.isArray(nextState.activityLog) ? nextState.activityLog : [];
  if (!nextItems.length) return;

  const prevIds = new Set(prevItems.map(item => item?.id).filter(Boolean));
  const newItems = nextItems.filter(item => !prevIds.has(item?.id));

  newItems.forEach(item => {
    const action = extractPlayerActionFromActivity(item, nextState.players || []);
    if (!action || action.playerId === socket.id) return;
    setTransientPlayerAction(action.playerId, action.text);
  });
}

function getTableUiScale(playerCount, radius, rect) {
  if (!rect) return 1;

  const opponents = Math.max(1, playerCount - 1);
  const lane = opponents > 1
    ? (Math.PI * 0.72 * radius) / Math.max(1, opponents - 1)
    : radius * 2;

  // Slightly conservative scaling keeps opponent cards from colliding on small screens.
  const laneScale = Math.min(1, lane / 185);
  const viewportScale = Math.min(1, rect.width / 1000, rect.height / 710);
  const safeScale = Math.max(0.5, Math.min(1, laneScale, viewportScale));
  return safeScale;
}

function applyTableUiScale(playerCount, radius, rect) {
  const scale = getTableUiScale(playerCount, radius, rect);
  document.documentElement.style.setProperty("--table-ui-scale", String(scale));
}

function animateChips(fromX, fromY, count) {
  const potEl = document.getElementById("pot");
  const potRect = potEl ? potEl.getBoundingClientRect() : null;
  const cx = potRect ? potRect.left + (potRect.width / 2) : window.innerWidth / 2;
  const cy = potRect ? potRect.top + (potRect.height / 2) : window.innerHeight / 2;

  for (let i = 0; i < count; i++) {
    const chip = document.createElement("div");
    chip.className = "chip";
    chip.style.left = fromX + "px";
    chip.style.top = fromY + "px";
    
    // Random slight offset for each chip
    const offsetX = (Math.random() - 0.5) * 30;
    const offsetY = (Math.random() - 0.5) * 30;

    document.body.appendChild(chip);

    // Trigger animation after a tiny delay for reflow
    setTimeout(() => {
      chip.style.left = (cx + offsetX) + "px";
      chip.style.top = (cy + offsetY) + "px";
      chip.style.opacity = "0";
    }, 10);

    // Remove after animation completes
    setTimeout(() => chip.remove(), 800);
  }
}

function getTableGeometry() {
  const table = document.querySelector(".table");
  if (!table) {
    return { cx: window.innerWidth / 2, cy: window.innerHeight / 2, radius: 200, rect: null };
  }

  const rect = table.getBoundingClientRect();
  const cx = rect.width / 2;
  const cy = rect.height / 2;
  const radius = Math.max(90, Math.min(rect.width, rect.height) * 0.38);

  return { cx, cy, radius, rect };
}

function setScreen(screen) {
  currentScreen = screen;
  if (document.body) {
    document.body.setAttribute("data-screen", screen);
  }
  const homeScreen = document.getElementById("homeScreen");
  const lobbyScreen = document.getElementById("lobbyScreen");
  const tableScreen = document.getElementById("tableScreen");
  const chatPanel = document.getElementById("chatPanel");
  if (homeScreen) homeScreen.classList.toggle("hidden", screen !== "home");
  if (lobbyScreen) lobbyScreen.classList.toggle("hidden", screen !== "lobby");
  if (tableScreen) tableScreen.classList.toggle("hidden", screen !== "table");
  if (chatPanel) chatPanel.classList.toggle("table-mode", screen === "table");
  updateCommunicationUis();
  syncVoiceConnection().catch(() => {});

  if (screen !== "table") {
    closeRulesPanel();
    hideReactionPanel();
  }
}

function renderChat(state) {
  const chatPanel = document.getElementById("chatPanel");
  const chatMessages = document.getElementById("chatMessages");
  const chatRoomLabel = document.getElementById("chatRoomLabel");

  if (!chatPanel || !chatMessages) return;

  if (chatRoomLabel) {
    chatRoomLabel.textContent = state.code ? `Room ${state.code}` : "Room chat";
  }

  const messages = state.chatMessages || [];
  const chatVisible = isChatAvailableForMe() && isChatPanelVisible();
  const myPlayerId = getPlayerId();

  let newFromOthers = 0;
  const nextKnownMessageIds = new Set();
  messages.forEach(message => {
    const messageId = message.id || `${message.createdAt || 0}:${message.playerId || ""}:${message.text || ""}`;
    nextKnownMessageIds.add(messageId);
    if (!knownChatMessageIds.has(messageId) && message.playerId !== myPlayerId) {
      newFromOthers++;
    }
  });

  if (chatVisible) {
    unreadChatCount = 0;
  } else if (newFromOthers > 0) {
    unreadChatCount += newFromOthers;
  }

  knownChatMessageIds = nextKnownMessageIds;
  const shouldScroll = messages.length !== lastChatCount;
  lastChatCount = messages.length;

  chatMessages.innerHTML = "";

  if (messages.length === 0) {
    const empty = document.createElement("div");
    empty.className = "chat-empty";
    empty.textContent = "No messages yet. Say hello.";
    chatMessages.appendChild(empty);
  } else {
    messages.forEach(message => {
      const row = document.createElement("div");
      row.className = "chat-message" + (message.playerId === myPlayerId ? " mine" : "");

      const meta = document.createElement("div");
      meta.className = "chat-meta";
      meta.textContent = message.playerId === myPlayerId ? "You" : message.name;

      const text = document.createElement("div");
      text.className = "chat-text";
      text.textContent = message.text;

      row.appendChild(meta);
      row.appendChild(text);
      chatMessages.appendChild(row);
    });
  }

  if (shouldScroll) {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  updateUnreadChatBadge();
}

function renderLobby(state) {
  const lobbyPlayers = document.getElementById("lobbyPlayers");
  const lobbyCount = document.getElementById("lobbyCount");
  const codeDisplay = document.getElementById("gameCodeDisplay");
  const enableTableVoice = document.getElementById("enableTableVoice");
  const enableTableChat = document.getElementById("enableTableChat");
  const allowAnyPlayerStart = document.getElementById("allowAnyPlayerStart");

  if (codeDisplay && state.code) codeDisplay.textContent = state.code;
  if (enableTableVoice) enableTableVoice.checked = !!state.tableSettings?.voiceEnabled;
  if (enableTableChat) enableTableChat.checked = state.tableSettings?.textChatEnabled !== false;
  if (allowAnyPlayerStart) allowAnyPlayerStart.checked = !!state.tableSettings?.allowAnyPlayerStart;
  const defaultBuyInInput = document.getElementById("defaultBuyIn");
  const allowRebuyCheckbox = document.getElementById("allowRebuy");
  const handLimitInput = document.getElementById("handLimit");
  const timeLimitInput = document.getElementById("timeLimit");
  if (defaultBuyInInput) defaultBuyInInput.value = String(state.tableSettings?.defaultBuyIn || 1000);
  if (allowRebuyCheckbox) allowRebuyCheckbox.checked = state.tableSettings?.allowRebuy !== false;
  if (handLimitInput) handLimitInput.value = state.tableSettings?.handLimit || "";
  if (timeLimitInput) timeLimitInput.value = state.tableSettings?.timeLimitMinutes || "";
  if (!lobbyPlayers || !lobbyCount) return;

  lobbyCount.textContent = `Players: ${state.players.length}`;
  lobbyPlayers.innerHTML = "";

  if (state.players.length === 0) {
    const empty = document.createElement("div");
    empty.className = "lobby-empty";
    empty.textContent = "No players seated yet.";
    lobbyPlayers.appendChild(empty);
    return;
  }

  state.players.forEach((p, i) => {
    const item = document.createElement("div");
    item.className = "lobby-player" + (p.id === socket.id ? " me" : "");
    const adminTag = p.playerId === state.hostPlayerId ? " [Admin]" : "";
    item.textContent = `${i + 1}. ${p.name}${adminTag}` + (p.id === socket.id ? " (You)" : "");
    lobbyPlayers.appendChild(item);
  });
}

// ------------------ BUTTON LOGIC ------------------
function updateButtons(state) {
  const me = state.players.find(p => p.id === socket.id);
  const myIndex = state.players.findIndex(p => p.id === socket.id);
  const isHost = !!me && !!state.hostPlayerId && me.playerId === state.hostPlayerId;
  const canStartByPermission = isHost || !!state.tableSettings?.allowAnyPlayerStart;

  const isMyTurn = myIndex === state.currentPlayer;

  const fold = document.getElementById("foldBtn");
  const check = document.getElementById("checkBtn");
  const call = document.getElementById("callBtn");
  const raise = document.getElementById("raiseBtn");
  const raisePanel = document.getElementById("raisePanel");
  const raiseAmount = document.getElementById("raiseAmount");
  const raiseHint = document.getElementById("raiseHint");
  const quickRaiseButtons = document.querySelectorAll(".raise-quick-btn");
  const allInButton = document.querySelector(".raise-quick-btn.allin");
  const submitRaiseBtn = document.getElementById("submitRaiseBtn");
  const revealHandBtn = document.getElementById("revealHandBtn");
  const startBtn = document.getElementById("startBtn");
  const sbInput = document.getElementById("sb");
  const bbInput = document.getElementById("bb");
  const enableTableVoice = document.getElementById("enableTableVoice");
  const enableTableChat = document.getElementById("enableTableChat");
  const allowAnyPlayerStart = document.getElementById("allowAnyPlayerStart");

  const { minRaise, maxRaise } = getRaiseBounds(state);
  const canRaise = !!me && !me.folded && maxRaise >= minRaise;
  const canAllIn = !!me && !me.folded && me.chips > 0;
  const canRevealNow = state.stage === "showdown" && !!me && !me.folded && !me.showdownRevealed;

  if (revealHandBtn) {
    revealHandBtn.classList.toggle("hidden", !canRevealNow);
    revealHandBtn.disabled = !canRevealNow;
  }

  // disable start if game running (but allow when paused so admin can restart)
  startBtn.disabled = (state.stage !== "waiting" && !state.paused) || state.players.length < 2 || !canStartByPermission;

  // disable blind inputs if game running
  sbInput.disabled = state.stage !== "waiting" || !isHost;
  bbInput.disabled = state.stage !== "waiting" || !isHost;
  if (enableTableVoice) enableTableVoice.disabled = state.stage !== "waiting" || !isHost;
  if (enableTableChat) enableTableChat.disabled = state.stage !== "waiting" || !isHost;
  if (allowAnyPlayerStart) allowAnyPlayerStart.disabled = state.stage !== "waiting" || !isHost;
  const defaultBuyInInput = document.getElementById("defaultBuyIn");
  const allowRebuyCheckbox = document.getElementById("allowRebuy");
  const handLimitInput = document.getElementById("handLimit");
  const timeLimitInput = document.getElementById("timeLimit");
  if (defaultBuyInInput) defaultBuyInInput.disabled = state.stage !== "waiting" || !isHost;
  if (allowRebuyCheckbox) allowRebuyCheckbox.disabled = state.stage !== "waiting" || !isHost;
  if (handLimitInput) handLimitInput.disabled = state.stage !== "waiting" || !isHost;
  if (timeLimitInput) timeLimitInput.disabled = state.stage !== "waiting" || !isHost;

  const adminControls = document.getElementById("adminControls");
  const adminPendingBadge = document.getElementById("adminPendingBadge");
  const pendingCount = Array.isArray(state.pendingJoinRequests) ? state.pendingJoinRequests.length : 0;
  const adminAvailable = isHost && state.stage !== "waiting";

  if (adminControls) {
    adminControls.classList.toggle("hidden", !adminAvailable);
  }
  if (adminPendingBadge) {
    adminPendingBadge.textContent = String(pendingCount);
    adminPendingBadge.classList.toggle("hidden", pendingCount === 0 || !adminAvailable);
  }

  syncJoinUi(!!currentGameCode);

  // disable all by default
  fold.disabled = true;
  check.disabled = true;
  call.disabled = true;
  raise.disabled = true;
  quickRaiseButtons.forEach(btn => { btn.disabled = true; });
  if (allInButton) allInButton.disabled = true;
  if (submitRaiseBtn) submitRaiseBtn.disabled = true;

  if (state.paused) {
    if (raisePanel) {
      raisePanel.classList.add("hidden");
      raisePanelOpen = false;
      raise.textContent = "Raise";
    }
    if (allInButton) allInButton.disabled = true;
    if (submitRaiseBtn) submitRaiseBtn.disabled = true;
    return;
  }

  if (raisePanel) {
    const shouldShowPanel = raisePanelOpen && isMyTurn && (canRaise || canAllIn);
    raisePanel.classList.toggle("hidden", !shouldShowPanel);
    if (!shouldShowPanel) {
      raisePanelOpen = false;
      raise.textContent = "Raise";
    }
  }

  if (raiseAmount) {
    raiseAmount.min = String(minRaise);
    raiseAmount.max = String(Math.max(minRaise, maxRaise));
    raiseAmount.disabled = !isMyTurn || !canRaise || !raisePanelOpen;
  }

  if (raiseHint) {
    raiseHint.textContent = maxRaise > 0 ? `Min ${minRaise} · Max ${maxRaise}` : `Min ${minRaise}`;
  }

  if (me) {
    pendingRaise = clampRaiseValue(state, pendingRaise || minRaise) || pendingRaise;
    syncRaiseInput(pendingRaise);
  }

  if (!isMyTurn || !me || me.folded) return;

  // fold always allowed
  fold.disabled = false;

  // check vs call
  if (state.currentBet === me.bet) {
    check.disabled = false;
  } else {
    if (me.chips > 0) call.disabled = false;
  }

  // raise only if enough chips
  if (canRaise) {
    raise.disabled = false;
    quickRaiseButtons.forEach(btn => { btn.disabled = false; });
  }

  if (allInButton) allInButton.disabled = !canAllIn;
  if (submitRaiseBtn) submitRaiseBtn.disabled = !isMyTurn || !canRaise || !raisePanelOpen;
}

// ------------------ STATE UPDATE ------------------
function renderState(s, options = {}) {
  const { skipAnimations = false, prevState = null } = options;
  latestState = s;
  const me = s.players.find(p => p.id === socket.id);
  const prevMe = prevState?.players?.find(p => p.id === socket.id) || null;
  const handDiv = document.getElementById("hand");
  const handMeta = document.getElementById("handMeta");
  const tableScreen = document.getElementById("tableScreen");
  const revealHands = s.stage === "showdown";

  currentTablePolicy = {
    voiceEnabled: !!s.tableSettings?.voiceEnabled,
    textChatEnabled: s.tableSettings?.textChatEnabled !== false,
    voiceReady: !!s.voiceReady,
    voiceRelayReady: !!s.voiceRelayReady,
    voiceIceServers: Array.isArray(s.voiceIceServers) ? s.voiceIceServers : []
  };
  updateCommunicationUis();

  if (tableScreen) {
    tableScreen.classList.toggle("showdown-mode", revealHands);
  }

  const isMyTurn = s.currentPlayer === s.players.findIndex(p => p.id === socket.id);
  const shouldCountdown = !s.paused && s.stage !== "waiting" && s.stage !== "ended" && isMyTurn;
  if (shouldCountdown) {
    startCountdown(s.actionTimer || actionTimer);
  } else {
    stopCountdown();
  }

  if (s.paused) {
    stopTurnSnakeProgress();
  } else {
    syncTurnSnake(s, prevState, isMyTurn);
  }

  const isInGame = s.players.some(p => p.id === socket.id);
  if (!isInGame && currentGameCode) {
    joined = false;
    currentGameCode = null;
  }

  if (!currentGameCode) {
    if (tableScreen) {
      tableScreen.classList.remove("showdown-mode");
    }
    setRaisePanelOpen(false);
    stopTurnSnakeProgress();
    disconnectVoice().catch(() => {});
    setScreen("home");
    return;
  }

  setScreen(s.stage === "waiting" ? "lobby" : "table");
  const becameUnpaused = !!prevState?.paused && !s.paused;
  if (s.stage === "waiting") {
    closeAdminPanel();
  }
  if (becameUnpaused) {
    closeAdminPanel();
  }
  renderLobby(s);
  renderChat(s);
  renderActivityLog(s);
  renderTableSummary(s);

  const pauseBanner = document.getElementById("pauseBanner");
  const pauseOverlay = document.getElementById("pauseOverlay");
  if (pauseBanner) {
    pauseBanner.classList.toggle("hidden", !s.paused);
    pauseBanner.textContent = s.pauseReason || "Game paused.";
  }
  if (pauseOverlay) {
    pauseOverlay.classList.toggle("hidden", !s.paused);
  }

  // Update admin controls visibility even during active game (for when admin takes over mid-game)
  const isHost = !!me && !!s.hostPlayerId && me.playerId === s.hostPlayerId;
  const adminControls = document.getElementById("adminControls");
  const adminPendingBadge = document.getElementById("adminPendingBadge");
  const pendingCount = Array.isArray(s.pendingJoinRequests) ? s.pendingJoinRequests.length : 0;
  const adminAvailable = isHost && s.stage !== "waiting";

  if (adminControls) {
    adminControls.classList.toggle("hidden", !adminAvailable);
  }
  if (adminPendingBadge) {
    adminPendingBadge.textContent = String(pendingCount);
    adminPendingBadge.classList.toggle("hidden", pendingCount === 0 || !adminAvailable);
  }

  const wasHost = !!prevState && !!prevState.hostPlayerId && me?.playerId === prevState.hostPlayerId;
  const becameHost = isHost && !wasHost;
  if (becameHost && s.stage !== "waiting") {
    openAdminPanel();
  }

  const prevActivePlayers = Array.isArray(prevState?.players)
    ? prevState.players.filter(p => !p.disconnected).length
    : null;
  const currentActivePlayers = Array.isArray(s.players)
    ? s.players.filter(p => !p.disconnected).length
    : null;
  const activePlayerLeft = prevActivePlayers !== null && currentActivePlayers !== null && currentActivePlayers < prevActivePlayers;
  const justPaused = !!s.paused && !prevState?.paused;
  if (isHost && justPaused && activePlayerLeft) {
    openAdminPanel();
  }

  if (s.stage === "waiting") {
    updateButtons(s);
    return;
  }

  // ---- Pot ----
  document.getElementById("pot").innerText = `Pot: ${s.pot}`;

  const { cx, cy, radius, rect } = getTableGeometry();
  applyTableUiScale(s.players.length, radius, rect);
  const opponents = s.players.filter(p => p.id !== socket.id);
  const seatPositions = {};

  // Precompute positions first so chip animation can use the actor's seat on this client's view.
  opponents.forEach((p, i) => {
    const angle = opponents.length === 1
      ? Math.PI * 1.5
      : (Math.PI * 1.15) + ((Math.PI * 0.7) * (i / Math.max(1, opponents.length - 1)));
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle);

    seatPositions[p.id] = { x, y };

    playerPositions[p.id] = {
      x: rect ? rect.left + x : x,
      y: rect ? rect.top + y : y
    };
  });

  if (me) {
    const mySeatY = Math.min(cy + radius * 0.92, cy + radius - 18);
    seatPositions[me.id] = { x: cx, y: mySeatY };

    playerPositions[me.id] = {
      x: window.innerWidth / 2,
      y: window.innerHeight - 160
    };
  }

  // ---- Chip Animation ----
  if (!skipAnimations && lastPot < s.pot) {
    const potIncrease = s.pot - lastPot;
    const chipCount = Math.min(Math.ceil(potIncrease / 20), 8);

    const actorId = s.lastActionPlayerId;
    const actorPos = actorId ? playerPositions[actorId] : null;

    if (actorPos) {
      animateChips(actorPos.x, actorPos.y, chipCount);
    }
  }

  lastPot = s.pot;

  // ---- Community Cards ----
  const communityCards = s.community || [];
  const prevCommunityCount = Array.isArray(prevState?.community) ? prevState.community.length : communityCards.length;
  const communityDealFromCount = skipAnimations || prevCommunityCount >= communityCards.length
    ? communityCards.length
    : prevCommunityCount;
  renderCards(document.getElementById("community"), communityCards, false, {
    dealFromCount: communityDealFromCount,
    skipAnimations,
    dealStaggerMs: DEAL_STAGGER_MS,
    playDealSound: true
  });

  if (handDiv) {
    const myCards = me?.hand || [];
    const prevMyCount = Array.isArray(prevMe?.hand) ? prevMe.hand.length : myCards.length;
    const myDealFromCount = skipAnimations || prevMyCount >= myCards.length
      ? myCards.length
      : prevMyCount;

    const isPeekable = !revealHands && myCards.length > 0 && !getAlwaysShowMyCards();
    renderPeekableHand(handDiv, myCards, {
      dealFromCount: myDealFromCount,
      skipAnimations,
      dealStaggerMs: DEAL_STAGGER_MS,
      playDealSound: true,
      peekable: isPeekable
    });

    const peekHint = document.getElementById("peekHint");
    if (peekHint) {
      peekHint.classList.toggle("hidden", !isPeekable);
    }
  }

  if (handMeta) {
    if (me) {
      const turnText = isMyTurn ? "Your turn" : "Waiting";
      const winProb = estimateVisibleWinProbability(s, me);
      const winProbText = Number.isFinite(winProb) ? `Win: ${winProb.toFixed(1)}%` : "Win: --";
      handMeta.textContent = `${me.name}  |  Chips: ${me.chips}  |  Bet: ${me.bet}  |  ${turnText}  |  ${winProbText}`;
    } else {
      handMeta.textContent = "";
    }
  }

  // ---- Players Rendering ----
  const playersDiv = document.getElementById("players");
  playersDiv.innerHTML = "";

  opponents.forEach((p, i) => {
    const angle = opponents.length === 1
      ? Math.PI * 1.5
      : (Math.PI * 1.15) + ((Math.PI * 0.7) * (i / Math.max(1, opponents.length - 1)));
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle);

    const div = document.createElement("div");
    const actualIndex = s.players.findIndex(player => player.id === p.id);
    const isTurnPlayer = actualIndex === s.currentPlayer;
    div.className = "player" + (isTurnPlayer ? " turn" : "") + (p.folded ? " folded" : "");
    div.dataset.playerId = p.id;

    div.style.left = `${x}px`;
    div.style.top = `${y}px`;

    div.innerHTML = `
      <div class="name${isTurnPlayer ? " turn-progress-active" : ""}"><span>${p.name}</span>${rolePins(p.role)}</div>
      <div class="chips">💰 ${p.chips}</div>
      ${getShowChipsBreakdown() ? `<div class="chips-breakdown">Buy-in: ${p.initialBuyIn || 0} · Top-ups: ${p.adminTopUps || 0}</div>` : ""}
      <div class="bet">Bet: ${p.bet}</div>
      ${p.folded ? '<div class="status folded-status">Folded</div>' : ''}
      ${p.status === 'leaving_pending' ? '<div class="status warning-status">Leaving - game paused</div>' : ''}
      ${p.status === 'left_settled' ? '<div class="status left-status">Left game</div>' : ''}
      <div class="cards" id="cards-${actualIndex}"></div>
      <div class="player-action-badge${getTransientPlayerActionText(p.id) ? "" : " hidden"}">${escapeHtml(getTransientPlayerActionText(p.id))}</div>
    `;

    playersDiv.appendChild(div);

    const cardsDiv = div.querySelector(`#cards-${actualIndex}`);
    const shouldReveal = revealHands && !!p.showdownRevealed;
    const opponentCards = p.hand || [];
    const prevPlayer = prevState?.players?.find(player => player.id === p.id) || null;
    const prevOpponentCount = Array.isArray(prevPlayer?.hand) ? prevPlayer.hand.length : opponentCards.length;
    const opponentDealFromCount = skipAnimations || prevOpponentCount >= opponentCards.length
      ? opponentCards.length
      : prevOpponentCount;

    renderCards(cardsDiv, opponentCards, !shouldReveal, {
      dealFromCount: opponentDealFromCount,
      skipAnimations,
      dealStaggerMs: DEAL_STAGGER_MS,
      playDealSound: true
    });
    if (p.folded) {
      cardsDiv?.classList.add("folded-cards");
    }
  });

  const dealer = s.players.find(p => p.role === "D");
  const dealerSeat = dealer ? seatPositions[dealer.id] : null;
  if (dealer && dealerSeat) {
    const toCenterX = cx - dealerSeat.x;
    const toCenterY = cy - dealerSeat.y;
    const len = Math.hypot(toCenterX, toCenterY) || 1;
    const offset = 34;

    const puck = document.createElement("div");
    puck.className = "dealer-puck";
    puck.textContent = "D";
    puck.style.left = `${dealerSeat.x + (toCenterX / len) * offset}px`;
    puck.style.top = `${dealerSeat.y + (toCenterY / len) * offset}px`;
    playersDiv.appendChild(puck);
  }

  if (revealHands && me && handMeta) {
    const showdownWinProb = estimateVisibleWinProbability(s, me);
    const showdownWinProbText = Number.isFinite(showdownWinProb)
      ? `Win: ${showdownWinProb.toFixed(1)}%`
      : "Win: --";
    handMeta.textContent = `${me.name}  |  Showdown  |  ${showdownWinProbText}`;
  }

  updateButtons(s);
  pendingRaise = clampRaiseValue(s, pendingRaise || s.minRaiseSize || 1) || pendingRaise;
  syncRaiseInput(pendingRaise);
}

socket.on("gameCreated", ({ code }) => {
  currentGameCode = code;
  joined = true;
  autoRejoinPending = false;
  saveSession({ code, name: getCurrentPlayerName() });
});

socket.on("gameJoined", ({ code, pendingNextHand }) => {
  currentGameCode = code;
  joined = true;
  autoRejoinPending = false;
  saveSession({ code, name: getCurrentPlayerName() });
  if (pendingNextHand) {
    showToast("Approved! You will play when the next hand starts.");
  }
});

socket.on("joinRequestPending", (data) => {
  showToast(data?.message || "Join request sent. Waiting for admin approval.");
});

socket.on("joinRequestRejected", (data) => {
  autoRejoinPending = false;
  showToast(data?.message || "Your join request was rejected.");
});

socket.on("connect", () => {
  tryAutoRejoin(true);
});

if (socket.connected) {
  tryAutoRejoin(true);
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && socket.connected) {
    tryAutoRejoin(true);
  }
});

document.addEventListener("pointerdown", (event) => {
  if (!isChatPanelVisible() || !isChatAvailableForMe()) return;

  const chatPanel = document.getElementById("chatPanel");
  const chatToggle = document.getElementById("chatPanelToggleBtn");
  if (!chatPanel) return;

  const target = event.target;
  if (chatPanel.contains(target)) return;
  if (chatToggle && chatToggle.contains(target)) return;

  hideChatPanel();
});

document.addEventListener("pointerdown", (event) => {
  if (!reactionPanelOpen) return;

  const panel = document.getElementById("reactionPickerPanel");
  const toggle = document.getElementById("reactionPanelToggleBtn");
  const target = event.target;

  if (panel && panel.contains(target)) return;
  if (toggle && toggle.contains(target)) return;

  hideReactionPanel();
});

document.addEventListener("pointerdown", (event) => {
  if (!isEmojiPickerVisible()) return;

  const picker = document.getElementById("emojiPicker");
  const toggle = document.getElementById("emojiToggleBtn");
  const target = event.target;

  if (picker && picker.contains(target)) return;
  if (toggle && toggle.contains(target)) return;

  hideEmojiPicker();
});

socket.on("state", (s) => {
  const prev = latestState;
  latestState = s;
  handleGameplaySfx(prev, s);
  updatePlayerActionBadgesFromActivity(prev, s);
  renderState(s, { prevState: prev });
});

socket.on("reactionPlayed", ({ playerId, reactionKey }) => {
  if (!playerId || !reactionKey) return;
  playQuickReactionAnimation(playerId, reactionKey);
});

socket.on("timeout", () => {
  showToast("You ran out of time!");
});

socket.on("leftGame", (data) => {
  joined = false;
  currentGameCode = null;
  autoRejoinPending = false;
  setRaisePanelOpen(false);
  stopTurnSnakeProgress();
  lastChatCount = 0;
  unreadChatCount = 0;
  knownChatMessageIds = new Set();
  hideEmojiPicker();
  hideReactionPanel();
  disconnectVoice().catch(() => {});
  clearTransientPlayerActions();
  clearSession();
  syncJoinUi(false);
  setScreen("home");
  showToast(data?.message || "You left the game.");
});

window.addEventListener("resize", () => {
  if (latestState) {
    renderState(latestState, { skipAnimations: true });
  }
});

// ------------------ SHOWDOWN ------------------
socket.on("showdown", (data) => {
  playSfx("win", { minGapMs: 30 });
  const winnersText = data.winners.length > 1
    ? `${data.winners.join(", ")} win`
    : `${data.winners[0]} wins`;

  showToast(`${winnersText} with ${data.hand}. Pot: ${data.pot}`);
});

// ------------------ ERRORS ------------------
socket.on("errorMsg", (msg) => {
  const text = String(msg || "").trim();

  if (autoRejoinPending && /game not found/i.test(text)) {
    autoRejoinPending = false;
    clearSession();
    return;
  }

  // Rejoin can race with visibility/connect events; this is safe to ignore.
  if (/already in this game/i.test(text)) {
    autoRejoinPending = false;
    return;
  }

  autoRejoinPending = false;

  // Non-blocking error feedback avoids stacked browser popups on tab switching.
  const now = Date.now();
  if (text && (text !== lastErrorToastText || now - lastErrorToastAt > 2000)) {
    showToast(text);
    lastErrorToastText = text;
    lastErrorToastAt = now;
  }
});

if (typeof module !== "undefined" && typeof module.exports !== "undefined") {
  module.exports = {
    renderState,
    openAdminPanel,
    closeAdminPanel,
    updateButtons,
    resumeGameRequest,
    setCurrentGameCode: (code) => { currentGameCode = code; }
  };
}
