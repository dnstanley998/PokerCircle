const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

function splitCsv(value) {
  return String(value || "")
    .split(",")
    .map(v => v.trim())
    .filter(Boolean);
}

function getVoiceIceServers() {
  const stunUrls = splitCsv(process.env.VOICE_STUN_URLS)
    .concat([
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
      "stun:stun2.l.google.com:19302",
      "stun:stun3.l.google.com:19302",
      "stun:stun4.l.google.com:19302",
      "stun:openrelay.metered.ca:80"
    ])
    .filter((v, i, arr) => arr.indexOf(v) === i);

  const turnUrls = splitCsv(process.env.VOICE_TURN_URLS);
  const turnUsername = String(process.env.VOICE_TURN_USERNAME || "").trim();
  const turnCredential = String(process.env.VOICE_TURN_CREDENTIAL || "").trim();

  const iceServers = [];

  // STUN servers
  if (stunUrls.length) {
    iceServers.push({ urls: stunUrls });
  }

  // Custom TURN if configured
  if (turnUrls.length && turnUsername && turnCredential) {
    iceServers.push({
      urls: turnUrls,
      username: turnUsername,
      credential: turnCredential
    });
  }

  // Free public TURN servers as fallback for mobile cellular
  // These are rate-limited but help with basic connectivity
  iceServers.push({
    urls: [
      "turn:openrelay.metered.ca:80",
      "turn:openrelay.metered.ca:443",
      "turns:openrelay.metered.ca:443",
      "turn:openrelay.metered.ca:443?transport=tcp"
    ],
    username: "openrelayproject",
    credential: "openrelayproject"
  });

  return iceServers;
}

function hasTurnRelayConfigured() {
  // Now always true since we include free public TURN servers
  return true;
}

app.use(express.static(path.join(__dirname, "public")));

// -------- ROOM MANAGEMENT --------
const games = {};
const socketToGame = {};
const RECONNECT_GRACE_MS = 120000;
const QUICK_REACTION_KEYS = new Set([
  "angry",
  "disappointed",
  "bluff",
  "lucky",
  "allin",
  "winner",
  "badbeat",
  "tilt",
  "thinking",
  "fold",
  "callme",
  "chips",
  "dealer",
  "shark",
  "sweat",
  "rivered"
]);
const QUICK_REACTION_COOLDOWN_MS = 1500;

function generateCode() {
  let code;
  do {
    code = Math.random().toString(36).substring(2, 8).toUpperCase();
  } while (games[code]);
  return code;
}

function createGameState(code) {
  return {
    code,
    hostPlayerId: null,
    players: [],
    deck: [],
    community: [],
    pot: 0,
    dealer: 0,
    currentPlayer: 0,
    stage: "waiting",
    currentBet: 0,
    lastRaiseSize: 0,
    SMALL_BLIND: 10,
    BIG_BLIND: 20,
    nextHandTimer: null,
    actionTimer: 45,
    lastActionPlayerId: null,
    lastAggressorId: null,
    chatMessages: [],
    activityLog: [],
    tableSettings: {
      voiceEnabled: false,
      textChatEnabled: true,
      allowAnyPlayerStart: false,
      defaultBuyIn: 1000,
      allowRebuy: true,
      handLimit: null,
      timeLimitMinutes: null
      ,
      autoEndWhenAloneMinutes: 1
    },
    stats: {
      handsPlayed: 0,
      totalBuyIns: 0,
      totalAdminTopUps: 0,
      totalInjected: 0,
      startTimestamp: null,
      timeLimitDeadline: null,
      endTimestamp: null,
      endedBy: null,
      endReason: null
    },
    paused: false,
    pauseReason: null,
    pendingInjections: [],
    pendingJoinRequests: [],
    gameEndSummary: null
  };
}

function createJoinRequest(type, name, playerId, socketId) {
  return {
    requestId: `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    type,
    playerId: String(playerId || "").trim() || null,
    name: String(name || "").trim() || "Unknown",
    socketId,
    requestedAt: Date.now()
  };
}

function removeJoinRequest(game, requestId) {
  if (!game || !Array.isArray(game.pendingJoinRequests)) return;
  game.pendingJoinRequests = game.pendingJoinRequests.filter(r => r.requestId !== requestId);
}

function findJoinRequest(game, requestId) {
  if (!game || !Array.isArray(game.pendingJoinRequests)) return null;
  return game.pendingJoinRequests.find(r => r.requestId === requestId) || null;
}

function buildPlayerState(game, socket, name, playerId) {
  const buyIn = Math.max(1, Number(game.tableSettings.defaultBuyIn || 1000));
  return {
    id: socket.id,
    name,
    chips: buyIn,
    bet: 0,
    folded: false,
    allIn: false,
    acted: false,
    totalBet: 0,
    disconnected: false,
    role: "",
    showdownRevealed: false,
    voiceReady: false,
    playerId: playerId || `p-${socket.id}`,
    reconnectTimer: null,
    lastReactionAt: 0,
    initialBuyIn: buyIn,
    adminTopUps: 0,
    totalInjected: buyIn,
    status: "active",
    leftSummary: null
  };
}

function clearAutoEndTimer(game) {
  if (!game || !game.aloneEndTimer) return;
  clearTimeout(game.aloneEndTimer);
  game.aloneEndTimer = null;
}

function scheduleAutoEndWhenAlone(game) {
  if (!game) return;
  clearAutoEndTimer(game);
  if (game.stage === "waiting" || game.stage === "ended") return;
  const connectedPlayers = game.players.filter(p => !p.disconnected);
  if (connectedPlayers.length !== 1) return;
  const delayMs = Math.max(1, Number(game.tableSettings.autoEndWhenAloneMinutes || 1)) * 60000;
  logActivity(game, `Only one player remains. Game will end automatically in ${Math.round(delayMs / 60000)} minute(s) unless others rejoin.`);
  game.aloneEndTimer = setTimeout(() => {
    const remaining = game.players.filter(p => !p.disconnected);
    if (remaining.length === 1 && game.stage !== "waiting" && game.stage !== "ended") {
      endGame(game, "Only one player remained after others left.");
    }
    game.aloneEndTimer = null;
  }, delayMs);
}

function applyPendingInjections(game) {
  if (!game || !Array.isArray(game.pendingInjections) || game.pendingInjections.length === 0) return;

  const pending = [...game.pendingInjections];
  game.pendingInjections = [];

  pending.forEach(injection => {
    const player = game.players.find(p => p.playerId === injection.playerId);
    if (!player) {
      logActivity(game, `Scheduled injection for unknown player ${injection.playerId} was skipped.`);
      return;
    }

    player.chips += injection.amount;
    player.adminTopUps += injection.amount;
    player.totalInjected += injection.amount;
    injection.appliedAt = Date.now();
    logActivity(game, `Admin applied ${injection.amount} chips to ${player.name}${injection.reason ? ` (${injection.reason})` : ""}.`);
  });
}

function pauseGame(game, reason) {
  if (!game || game.paused) return;
  game.paused = true;
  game.pauseReason = String(reason || "Game paused.");
  logActivity(game, game.pauseReason);
}

function resumeGame(game) {
  if (!game || !game.paused) return;
  game.paused = false;
  game.pauseReason = null;
  logActivity(game, "Game resumed.");

  game.players.forEach(player => {
    if (player.status === "leaving_pending") {
      player.status = "left_settled";
      player.disconnected = true;
      player.folded = true;
      player.acted = true;
    }
  });
}

function endGame(game, reason) {
  if (!game || game.stage === "ended") return;
  if (game.nextHandTimer) {
    clearTimeout(game.nextHandTimer);
    game.nextHandTimer = null;
  }
  clearAutoEndTimer(game);

  game.stage = "ended";
  game.paused = true;
  game.pauseReason = "Game ended.";
  game.stats.endTimestamp = Date.now();
  game.stats.endReason = String(reason || "Admin ended the game.");
  game.stats.endedBy = game.hostPlayerId;

  const totalChips = game.players.reduce((sum, p) => sum + (Number(p.chips) || 0), 0);
  game.gameEndSummary = {
    players: game.players.map(p => ({
      name: p.name,
      initialBuyIn: p.initialBuyIn || 0,
      adminTopUps: p.adminTopUps || 0,
      totalInjected: p.totalInjected || 0,
      finalChips: p.chips,
      netProfitLoss: p.chips - (p.totalInjected || 0),
      status: p.status,
      leftSummary: p.leftSummary || null
    })),
    totalChipsCirculation: totalChips,
    totalBuyIns: game.stats.totalBuyIns,
    totalAdminTopUps: game.stats.totalAdminTopUps,
    handsPlayed: game.stats.handsPlayed,
    durationMs: game.stats.startTimestamp ? Date.now() - game.stats.startTimestamp : 0,
    reason: game.stats.endReason
  };

  logActivity(game, `Game ended: ${game.stats.endReason}`);
  broadcast(game);
}

function isHostPlayer(game, player) {
  return !!game && !!player && !!player.playerId && player.playerId === game.hostPlayerId;
}

function reassignHostIfNeeded(game, reason = "") {
  if (!game) return;

  if (!Array.isArray(game.players) || game.players.length === 0) {
    game.hostPlayerId = null;
    return;
  }

  const activeHost = game.players.find(p => p.playerId === game.hostPlayerId && !p.disconnected);
  if (activeHost) return;

  const nextHost = game.players.find(p => !p.disconnected) || game.players[0];
  if (!nextHost) {
    game.hostPlayerId = null;
    return;
  }

  const previousHostId = game.hostPlayerId;
  game.hostPlayerId = nextHost.playerId;

  if (previousHostId !== game.hostPlayerId) {
    logActivity(game, `${nextHost.name} is now the room admin.${reason ? ` ${reason}` : ""}`.trim());
  }
}

function logActivity(game, text) {
  if (!game) return;

  game.activityLog.push({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    text: String(text || "").trim(),
    createdAt: Date.now()
  });

  if (game.activityLog.length > 8) {
    game.activityLog = game.activityLog.slice(-8);
  }
}

function applyPendingInjections(game) {
  if (!game || !Array.isArray(game.pendingInjections) || game.pendingInjections.length === 0) return;

  const pending = [...game.pendingInjections];
  game.pendingInjections = [];

  pending.forEach(injection => {
    const player = game.players.find(p => p.playerId === injection.playerId);
    if (!player) {
      logActivity(game, `Scheduled injection for unknown player ${injection.playerId} was skipped.`);
      return;
    }

    player.chips += injection.amount;
    player.adminTopUps += injection.amount;
    player.totalInjected += injection.amount;
    injection.appliedAt = Date.now();
    logActivity(game, `Admin applied ${injection.amount} chips to ${player.name}${injection.reason ? ` (${injection.reason})` : ""}.`);
  });
}

function pauseGame(game, reason) {
  if (!game || game.paused) return;
  game.paused = true;
  game.pauseReason = String(reason || "Game paused.");
  logActivity(game, game.pauseReason);
}

function resumeGame(game) {
  if (!game || !game.paused) return;
  game.paused = false;
  const reason = game.pauseReason;
  game.pauseReason = null;
  logActivity(game, "Game resumed.");

  game.players.forEach(player => {
    if (player.status === "leaving_pending") {
      player.status = "left_settled";
      player.disconnected = true;
      player.folded = true;
      player.acted = true;
    }
  });
}

function endGame(game, reason) {
  if (!game || game.stage === "ended") return;
  if (game.nextHandTimer) {
    clearTimeout(game.nextHandTimer);
    game.nextHandTimer = null;
  }

  game.stage = "ended";
  game.paused = true;
  game.pauseReason = "Game ended.";
  game.stats.endTimestamp = Date.now();
  game.stats.endReason = String(reason || "Admin ended the game.");
  game.stats.endedBy = game.hostPlayerId;

  const totalChips = game.players.reduce((sum, p) => sum + (Number(p.chips) || 0), 0);
  game.gameEndSummary = {
    players: game.players.map(p => ({
      name: p.name,
      initialBuyIn: p.initialBuyIn || 0,
      adminTopUps: p.adminTopUps || 0,
      totalInjected: p.totalInjected || 0,
      finalChips: p.chips,
      netProfitLoss: p.chips - (p.totalInjected || 0),
      status: p.status,
      leftSummary: p.leftSummary || null
    })),
    totalChipsCirculation: totalChips,
    totalBuyIns: game.stats.totalBuyIns,
    totalAdminTopUps: game.stats.totalAdminTopUps,
    handsPlayed: game.stats.handsPlayed,
    durationMs: game.stats.startTimestamp ? Date.now() - game.stats.startTimestamp : 0,
    reason: game.stats.endReason
  };

  logActivity(game, `Game ended: ${game.stats.endReason}`);
  broadcast(game);
}

function stageLabel(stage) {
  if (stage === "preflop") return "blinds";
  if (stage === "flop") return "flop";
  if (stage === "turn") return "turn";
  if (stage === "river") return "river";
  if (stage === "showdown") return "showdown";
  return "lobby";
}

function logPlayerAction(game, playerName, message) {
  logActivity(game, `${playerName} ${message} at ${stageLabel(game.stage)}.`);
}

// -------- DECK --------
function createDeck() {
  const suits = ["♠","♥","♦","♣"];
  const values = ["2","3","4","5","6","7","8","9","10","J","Q","K","A"];
  return suits.flatMap(s => values.map(v => ({ suit: s, value: v })));
}

function shuffle(d) {
  return d.sort(() => Math.random() - 0.5);
}

// -------- HAND EVALUATION --------
const VALUE_MAP = {
  "2":2,"3":3,"4":4,"5":5,"6":6,"7":7,"8":8,
  "9":9,"10":10,"J":11,"Q":12,"K":13,"A":14
};

function evaluateHand(cards) {
  const values = cards
    .map(c => VALUE_MAP[c.value])
    .sort((a, b) => b - a);

  const counts = {};
  values.forEach(v => {
    counts[v] = (counts[v] || 0) + 1;
  });

  const suitToValues = {};
  cards.forEach(c => {
    const v = VALUE_MAP[c.value];
    if (!suitToValues[c.suit]) suitToValues[c.suit] = [];
    suitToValues[c.suit].push(v);
  });

  Object.keys(suitToValues).forEach(s => {
    suitToValues[s].sort((a, b) => b - a);
  });

  function straightHigh(vals) {
    if (!vals || vals.length < 5) return 0;

    const unique = [...new Set(vals)].sort((a, b) => a - b);
    if (unique.includes(14)) unique.unshift(1); // Wheel support A-2-3-4-5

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

  function compareTiebreak(a, b) {
    const len = Math.max(a.length, b.length);
    for (let i = 0; i < len; i++) {
      const av = a[i] || 0;
      const bv = b[i] || 0;
      if (av > bv) return 1;
      if (av < bv) return -1;
    }
    return 0;
  }

  let bestFlushValues = null;
  let straightFlushHigh = 0;

  Object.values(suitToValues).forEach(suitedVals => {
    if (suitedVals.length < 5) return;

    const flushTop5 = suitedVals.slice(0, 5);
    if (!bestFlushValues || compareTiebreak(flushTop5, bestFlushValues) > 0) {
      bestFlushValues = flushTop5;
    }

    const sfHigh = straightHigh(suitedVals);
    if (sfHigh > straightFlushHigh) straightFlushHigh = sfHigh;
  });

  if (straightFlushHigh > 0) {
    return { category: 8, tiebreak: [straightFlushHigh] };
  }

  const groups = Object.keys(counts)
    .map(v => ({ value: Number(v), count: counts[v] }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return b.value - a.value;
    });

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

  const straight = straightHigh(values);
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

function compareHands(a, b) {
  if (a.category > b.category) return 1;
  if (a.category < b.category) return -1;

  const len = Math.max(a.tiebreak.length, b.tiebreak.length);
  for (let i = 0; i < len; i++) {
    const av = a.tiebreak[i] || 0;
    const bv = b.tiebreak[i] || 0;
    if (av > bv) return 1;
    if (av < bv) return -1;
  }

  return 0;
}

function handName(score) {
  const names = {
    8: "Straight Flush",
    7: "Four of a Kind",
    6: "Full House",
    5: "Flush",
    4: "Straight",
    3: "Three of a Kind",
    2: "Two Pair",
    1: "Pair",
    0: "High Card"
  };

  return names[score] || "High Card";
}

function isBettingStage(game) {
  return ["preflop", "flop", "turn", "river"].includes(game.stage);
}

function canAct(player) {
  return !!player && !player.folded && !player.allIn;
}

function countContenders(game) {
  return game.players.filter(p => !p.folded).length;
}

function postChips(game, player, amount) {
  const paid = Math.max(0, Math.min(player.chips, amount));
  player.chips -= paid;
  player.bet += paid;
  player.totalBet += paid;
  game.pot += paid;

  if (player.chips === 0) {
    player.allIn = true;
  }

  return paid;
}

function nextActingIndex(game, startIndex, includeStart = true) {
  if (game.players.length === 0) return -1;

  for (let step = includeStart ? 0 : 1; step < game.players.length + 1; step++) {
    const idx = (startIndex + step + game.players.length) % game.players.length;
    if (canAct(game.players[idx])) return idx;
  }

  return -1;
}

function clearForNextHand(game) {
  game.players.forEach(p => {
    if (p.status === "pending") {
      p.status = "active";
    }
    p.hand = [];
    p.bet = 0;
    p.totalBet = 0;
    p.folded = false;
    p.allIn = false;
    p.acted = false;
    p.role = "";
    p.showdownRevealed = false;
  });

  game.pot = 0;
  game.community = [];
  game.currentBet = 0;
  game.lastRaiseSize = game.BIG_BLIND;
  game.lastActionPlayerId = null;
  game.lastAggressorId = null;
}

function finishHandAfterDelay(game) {
  game.nextHandTimer = setTimeout(() => {
    logActivity(game, "Next hand starting soon.");
    clearForNextHand(game);

    if (game.stats.handLimit && game.stats.handsPlayed >= game.stats.handLimit) {
      endGame(game, "Hand limit reached.");
      return;
    }

    if (game.stats.timeLimitDeadline && Date.now() >= game.stats.timeLimitDeadline) {
      endGame(game, "Time limit reached.");
      return;
    }

    game.players = game.players.filter(p => p.chips > 0 && !p.disconnected);

    if (game.players.length < 2) {
      game.stage = "waiting";
      game.nextHandTimer = null;
      game.dealer = 0;
      broadcast(game);
      return;
    }

    game.dealer = game.dealer % game.players.length;
    startGame(game);
  }, 5000);
}

function resolveUncontestedWin(game) {
  const remaining = game.players.filter(p => !p.folded);
  if (remaining.length !== 1) return false;

  const winner = remaining[0];
  winner.chips += game.pot;
  game.stage = "showdown";
  winner.showdownRevealed = true;

  logActivity(game, `${winner.name} wins the pot uncontested.`);

  broadcast(game);

  io.to(game.code).emit("showdown", {
    winners: [winner.name],
    pot: game.pot,
    hand: "Uncontested"
  });

  finishHandAfterDelay(game);
  return true;
}

function sendError(socket, msg) {
  socket.emit("errorMsg", msg);
}

function parsePlayerPayload(payload) {
  if (typeof payload === "string") {
    return { name: payload, playerId: null };
  }

  return {
    name: String(payload?.name || "").trim(),
    playerId: String(payload?.playerId || "").trim() || null
  };
}

function removeDisconnectedPlayer(gameCode, playerId) {
  const game = games[gameCode];
  if (!game) return;

  const idx = game.players.findIndex(p => p.playerId === playerId && p.disconnected);
  if (idx === -1) return;

  game.players.splice(idx, 1);

  if (game.players.length === 0) {
    delete games[gameCode];
    return;
  }

  game.dealer = game.dealer % game.players.length;
  reassignHostIfNeeded(game);

  if (game.stage !== "waiting") {
    if (countContenders(game) <= 1) {
      resolveUncontestedWin(game);
      return;
    }

    if (game.currentPlayer >= game.players.length) {
      game.currentPlayer = 0;
    }
  }

  broadcast(game);
}

function handlePlayerExit(game, socket, notifyClient = false) {
  const idx = game.players.findIndex(p => p.id === socket.id);
  if (idx === -1) return;

  const p = game.players[idx];

  if (p.reconnectTimer) {
    clearTimeout(p.reconnectTimer);
    p.reconnectTimer = null;
  }

  if (game.stage === "waiting") {
    logActivity(game, `${p.name} left the lobby.`);
    game.players.splice(idx, 1);
    if (game.players.length === 0) {
      delete games[game.code];
    } else {
      game.dealer = game.dealer % game.players.length;
      reassignHostIfNeeded(game);
    }

    if (notifyClient) {
      socket.emit("leftGame", { message: "You left the lobby." });
    }

    socket.leave(game.code);
    delete socketToGame[socket.id];
    if (games[game.code]) broadcast(game);
    return;
  }

  p.disconnected = true;
  p.folded = true;
  p.acted = true;
  p.hand = [];
  p.role = "";

  reassignHostIfNeeded(game);

  logActivity(game, `${p.name} left the hand.`);

  if (notifyClient) {
    socket.emit("leftGame", { message: "You left the game. The hand continues without you." });
  }

  socket.leave(game.code);
  delete socketToGame[socket.id];

  if (isBettingStage(game) && countContenders(game) === 1) {
    resolveUncontestedWin(game);
    return;
  }

  if (isBettingStage(game) && idx === game.currentPlayer) {
    nextTurn(game);
    return;
  }

  broadcast(game);
}

function handlePlayerLeaveRequest(game, socket) {
  const idx = game.players.findIndex(p => p.id === socket.id);
  if (idx === -1) return;

  const p = game.players[idx];
  p.status = "leaving_pending";
  p.disconnected = true;
  p.folded = true;
  p.acted = true;
  p.hand = [];
  p.role = "";
  p.leftSummary = {
    initialBuyIn: p.initialBuyIn || 0,
    adminTopUps: p.adminTopUps || 0,
    totalInjected: p.totalInjected || 0,
    chipsAtExit: p.chips,
    netProfitLoss: p.chips - (p.totalInjected || 0)
  };

  reassignHostIfNeeded(game, `${p.name} is leaving the table.`);
  pauseGame(game, `${p.name} is leaving the table.`);
  logActivity(game, `${p.name} has requested to leave. Game paused.`);

  if (p.reconnectTimer) {
    clearTimeout(p.reconnectTimer);
    p.reconnectTimer = null;
  }

  socket.leave(game.code);
  delete socketToGame[socket.id];
  socket.emit("leftGame", { message: "You left the table. The game is paused until admin resumes." });
  broadcast(game);
}

// -------- GAME FLOW --------
function startGame(game) {
  if (game.nextHandTimer) {
    clearTimeout(game.nextHandTimer);
    game.nextHandTimer = null;
  }

  if (game.stage === "ended") {
    broadcast(game);
    return;
  }

  if (game.paused) {
    game.paused = false;
    game.pauseReason = null;
    logActivity(game, "Game unpaused and new hand starting.");
  }

  if (game.players.length < 2) {
    game.stage = "waiting";
    broadcast(game);
    return;
  }

  applyPendingInjections(game);

  if (!game.stats.startTimestamp) {
    game.stats.startTimestamp = Date.now();
    if (Number.isFinite(game.tableSettings.timeLimitMinutes) && game.tableSettings.timeLimitMinutes > 0) {
      game.stats.timeLimitDeadline = Date.now() + Math.floor(Number(game.tableSettings.timeLimitMinutes) || 0) * 60000;
    }
  }

  game.stats.handsPlayed = (game.stats.handsPlayed || 0) + 1;
  game.stage = "preflop";
  logActivity(game, "New hand started.");
  game.deck = shuffle(createDeck());
  game.community = [];
  game.pot = 0;
  game.currentBet = 0;
  game.lastRaiseSize = game.BIG_BLIND;

  game.players.forEach(p => {
    p.hand = [game.deck.pop(), game.deck.pop()];
    p.bet = 0;
    p.totalBet = 0;
    p.folded = false;
    p.allIn = false;
    p.acted = false;
    p.role = "";
    p.showdownRevealed = false;
  });

  game.dealer = (game.dealer + 1 + game.players.length) % game.players.length;

  let sb;
  let bb;

  if (game.players.length === 2) {
    // Heads-up: dealer posts SB and acts first preflop.
    sb = game.dealer;
    bb = (game.dealer + 1) % game.players.length;
  } else {
    sb = (game.dealer + 1) % game.players.length;
    bb = (game.dealer + 2) % game.players.length;
  }

  game.players[game.dealer].role = "D";
  game.players[sb].role = "SB";
  game.players[bb].role = "BB";

  logActivity(game, `${game.players[game.dealer].name} is the dealer.`);
  logActivity(game, `${game.players[sb].name} posts small blind ${game.SMALL_BLIND}.`);
  logActivity(game, `${game.players[bb].name} posts big blind ${game.BIG_BLIND}.`);

  postChips(game, game.players[sb], game.SMALL_BLIND);
  postChips(game, game.players[bb], game.BIG_BLIND);
  game.lastActionPlayerId = game.players[bb]?.id || null;
  game.lastAggressorId = game.players[bb]?.id || null;

  game.currentBet = Math.max(game.players[sb].bet, game.players[bb].bet);

  if (game.players.length === 2) {
    game.currentPlayer = sb;
  } else {
    game.currentPlayer = (bb + 1) % game.players.length;
  }

  game.currentPlayer = nextActingIndex(game, game.currentPlayer, true);

  if (game.currentPlayer === -1) {
    nextStage(game);
    return;
  }

  broadcast(game);
}

function nextStage(game) {
  if (game.stage === "preflop") {
    game.community.push(game.deck.pop(), game.deck.pop(), game.deck.pop());
    game.stage = "flop";
  } else if (game.stage === "flop") {
    game.community.push(game.deck.pop());
    game.stage = "turn";
  } else if (game.stage === "turn") {
    game.community.push(game.deck.pop());
    game.stage = "river";
  } else {
    showdown(game);
    return;
  }

  game.players.forEach(p => {
    p.bet = 0;
    p.acted = false;
  });

  game.currentBet = 0;
  game.lastRaiseSize = game.BIG_BLIND;
  game.currentPlayer = nextActingIndex(game, (game.dealer + 1) % game.players.length, true);

  if (game.currentPlayer === -1) {
    if (game.stage === "river") showdown(game);
    else nextStage(game);
    return;
  }

  broadcast(game);
}

function nextTurn(game) {
  if (!isBettingStage(game)) return;

  const active = game.players.filter(canAct);

  if (countContenders(game) <= 1) {
    resolveUncontestedWin(game);
    return;
  }

  if (active.length === 0) {
    if (game.stage === "river") showdown(game);
    else nextStage(game);
    return;
  }

  const done = active.every(p => p.bet === game.currentBet && p.acted);
  if (done) {
    if (game.stage === "river") showdown(game);
    else nextStage(game);
    return;
  }

  game.currentPlayer = nextActingIndex(game, (game.currentPlayer + 1) % game.players.length, true);

  if (game.currentPlayer === -1) {
    if (game.stage === "river") showdown(game);
    else nextStage(game);
    return;
  }

  broadcast(game);
}

// -------- SHOWDOWN --------
function showdown(game) {
  if (game.stage === "showdown") return;

  game.stage = "showdown";

  const livePlayers = game.players.filter(p => !p.folded);
  if (livePlayers.length === 1) {
    resolveUncontestedWin(game);
    return;
  }

  const handById = {};
  livePlayers.forEach(p => {
    handById[p.id] = evaluateHand([...p.hand, ...game.community]);
  });

  const payoutById = {};
  const levels = [...new Set(game.players.map(p => p.totalBet).filter(v => v > 0))].sort((a, b) => a - b);

  let previousLevel = 0;

  levels.forEach(level => {
    let sidePotAmount = 0;

    game.players.forEach(p => {
      sidePotAmount += Math.max(0, Math.min(p.totalBet, level) - previousLevel);
    });

    const eligible = livePlayers.filter(p => p.totalBet >= level);
    if (eligible.length === 0 || sidePotAmount <= 0) {
      previousLevel = level;
      return;
    }

    let winners = [];
    let bestHand = null;

    eligible.forEach(p => {
      const h = handById[p.id];
      if (!bestHand || compareHands(h, bestHand) > 0) {
        bestHand = h;
        winners = [p];
      } else if (compareHands(h, bestHand) === 0) {
        winners.push(p);
      }
    });

    const share = Math.floor(sidePotAmount / winners.length);
    let remainder = sidePotAmount % winners.length;

    winners.forEach(p => {
      p.chips += share;
      payoutById[p.id] = (payoutById[p.id] || 0) + share;
    });

    if (remainder > 0) {
      const startSeat = (game.dealer + 1) % game.players.length;
      const ordered = [...winners].sort((a, b) => {
        const da = (game.players.findIndex(p => p.id === a.id) - startSeat + game.players.length) % game.players.length;
        const db = (game.players.findIndex(p => p.id === b.id) - startSeat + game.players.length) % game.players.length;
        return da - db;
      });

      for (let i = 0; i < remainder; i++) {
        const winner = ordered[i % ordered.length];
        winner.chips += 1;
        payoutById[winner.id] = (payoutById[winner.id] || 0) + 1;
      }
    }

    previousLevel = level;
  });

  const paidWinners = game.players.filter(p => (payoutById[p.id] || 0) > 0);
  const winningIds = new Set(paidWinners.map(p => p.id));
  game.players.forEach(p => {
    p.showdownRevealed = winningIds.has(p.id);
  });

  let bestOverall = handById[livePlayers[0].id];
  livePlayers.slice(1).forEach(p => {
    if (compareHands(handById[p.id], bestOverall) > 0) {
      bestOverall = handById[p.id];
    }
  });

  if (paidWinners.length > 0) {
    const winnersText = paidWinners.length > 1
      ? `${paidWinners.map(p => p.name).join(", ")} win`
      : `${paidWinners[0].name} wins`;

    const handRevealed = paidWinners.some(p => p.showdownRevealed);
    if (handRevealed) {
      logActivity(game, `${winnersText} with ${handName(bestOverall.category)}.`);
    } else {
      logActivity(game, `${winnersText}.`);
    }
  }

  broadcast(game);

  io.to(game.code).emit("showdown", {
    winners: paidWinners.map(p => p.name),
    pot: game.pot,
    hand: handName(bestOverall.category)
  });

  finishHandAfterDelay(game);
}


// -------- SOCKET --------
io.on("connection", socket => {

  socket.on("createGame", payload => {
    const { name, playerId } = parsePlayerPayload(payload);
    if (!name) { socket.emit("errorMsg", "Name is required."); return; }

    const code = generateCode();
    const game = createGameState(code);
    games[code] = game;
    socketToGame[socket.id] = code;
    socket.join(code);

    const newPlayer = buildPlayerState(game, socket, name, playerId);
    game.players.push(newPlayer);
    game.hostPlayerId = newPlayer.playerId;
    game.stats.totalBuyIns += newPlayer.initialBuyIn;
    game.stats.totalInjected += newPlayer.initialBuyIn;

    logActivity(game, `${name} created the game.`);

    socket.emit("gameCreated", { code });
    broadcast(game);
  });

  socket.on("joinGame", payload => {
    const { code, name, playerId } = {
      code: payload?.code,
      ...parsePlayerPayload(payload)
    };

    if (!name) { socket.emit("errorMsg", "Name is required."); return; }

    const upperCode = (code || "").toUpperCase().trim();
    const game = games[upperCode];

    if (!game) { socket.emit("errorMsg", "Game not found. Check the code and try again."); return; }
    if (game.players.some(p => p.id === socket.id)) { socket.emit("errorMsg", "Already in this game."); return; }

    const existing = playerId ? game.players.find(p => p.playerId === playerId) : null;
    if (existing) {
      if (!existing.disconnected && game.stage !== "waiting") {
        socket.emit("errorMsg", "That player is already connected to this game.");
        return;
      }

      if (game.stage !== "waiting") {
        if (game.pendingJoinRequests.some(r => r.playerId === existing.playerId)) {
          socket.emit("errorMsg", "A rejoin request for this player is already pending approval.");
          return;
        }

        const request = createJoinRequest("rejoin", name || existing.name, existing.playerId, socket.id);
        game.pendingJoinRequests.push(request);
        logActivity(game, `${request.name} requested to rejoin the table. Awaiting admin approval.`);
        socket.emit("joinRequestPending", {
          message: "Waiting for Admin approval.",
          requestId: request.requestId
        });
        broadcast(game);
        return;
      }

      const oldSocketId = existing.id;
      existing.id = socket.id;
      existing.name = name || existing.name;
      existing.disconnected = false;
      existing.voiceReady = false;
      existing.status = "active";
      if (existing.reconnectTimer) {
        clearTimeout(existing.reconnectTimer);
        existing.reconnectTimer = null;
      }
      clearAutoEndTimer(game);

      if (oldSocketId && socketToGame[oldSocketId]) {
        delete socketToGame[oldSocketId];
      }

      socketToGame[socket.id] = upperCode;
      socket.join(upperCode);
      reassignHostIfNeeded(game);
      socket.emit("gameJoined", { code: upperCode, reconnected: true });
      logActivity(game, `${existing.name} rejoined the game.`);
      broadcast(game);
      return;
    }

    if (game.stage !== "waiting") {
      if (game.pendingJoinRequests.some(r => r.playerId === playerId || r.socketId === socket.id)) {
        socket.emit("errorMsg", "A join request for this player is already pending approval.");
        return;
      }

      const request = createJoinRequest("new", name, playerId, socket.id);
      game.pendingJoinRequests.push(request);
      logActivity(game, `${request.name} requested to join the table. Awaiting admin approval.`);
      socket.emit("joinRequestPending", {
        message: "Waiting for Admin approval.",
        requestId: request.requestId
      });
      broadcast(game);
      return;
    }

    socketToGame[socket.id] = upperCode;
    socket.join(upperCode);

    const newPlayer = buildPlayerState(game, socket, name, playerId);
    game.players.push(newPlayer);
    game.stats.totalBuyIns += newPlayer.initialBuyIn;
    game.stats.totalInjected += newPlayer.initialBuyIn;

    logActivity(game, `${name} joined the lobby.`);

    socket.emit("gameJoined", { code: upperCode });
    broadcast(game);
  });

  socket.on("start", data => {
    const game = games[socketToGame[socket.id]];
    if (!game || game.stage !== "waiting") return;

    const starter = game.players.find(p => p.id === socket.id && !p.disconnected);
    if (!starter) return;

    const isHost = isHostPlayer(game, starter);
    if (!isHost && !game.tableSettings.allowAnyPlayerStart) {
      sendError(socket, "Only the room admin can start the game.");
      return;
    }

    game.players = game.players.filter(p => !p.disconnected);
    reassignHostIfNeeded(game);
    if (game.players.length < 2) {
      broadcast(game);
      return;
    }

    game.SMALL_BLIND = Math.max(1, Math.floor(Number(data?.sb) || 10));
    game.BIG_BLIND = Math.max(game.SMALL_BLIND + 1, Math.floor(Number(data?.bb) || 20));
    game.actionTimer = Math.max(10, Math.min(120, Number(data?.actionTimer) || 45));
    game.tableSettings.defaultBuyIn = Number(data?.defaultBuyIn) > 0 ? Number(data?.defaultBuyIn) : game.tableSettings.defaultBuyIn;
    game.tableSettings.allowRebuy = data?.allowRebuy !== false;
    game.tableSettings.voiceEnabled = !!data?.voiceEnabled;
    game.tableSettings.textChatEnabled = data?.textChatEnabled !== false;
    game.tableSettings.handLimit = Number(data?.handLimit) > 0 ? Number(data?.handLimit) : null;
    game.tableSettings.timeLimitMinutes = Number(data?.timeLimitMinutes) > 0 ? Number(data?.timeLimitMinutes) : null;

    logActivity(game, `Hand timer set to ${game.actionTimer}s.`);
    logActivity(game, `Table voice ${game.tableSettings.voiceEnabled ? "enabled" : "disabled"}.`);
    logActivity(game, `Table chat ${game.tableSettings.textChatEnabled ? "enabled" : "disabled"}.`);
    if (game.tableSettings.handLimit) logActivity(game, `Hand limit set to ${game.tableSettings.handLimit}.`);
    if (game.tableSettings.timeLimitMinutes) logActivity(game, `Time limit set to ${game.tableSettings.timeLimitMinutes} minutes.`);

    startGame(game);
  });

  socket.on("setAllowAnyPlayerStart", payload => {
    const game = games[socketToGame[socket.id]];
    if (!game || game.stage !== "waiting") return;

    const player = game.players.find(p => p.id === socket.id && !p.disconnected);
    if (!player || !isHostPlayer(game, player)) {
      sendError(socket, "Only the room admin can change start permissions.");
      return;
    }

    const enabled = !!payload?.enabled;
    if (game.tableSettings.allowAnyPlayerStart === enabled) return;

    game.tableSettings.allowAnyPlayerStart = enabled;
    logActivity(game, `Room admin ${enabled ? "enabled" : "disabled"} 'any player can start'.`);
    broadcast(game);
  });

  socket.on("setLobbyTablePolicy", payload => {
    const game = games[socketToGame[socket.id]];
    if (!game || game.stage !== "waiting") return;

    const player = game.players.find(p => p.id === socket.id && !p.disconnected);
    if (!player || !isHostPlayer(game, player)) {
      sendError(socket, "Only the room admin can change table settings.");
      return;
    }

    const nextVoiceEnabled = !!payload?.voiceEnabled;
    const nextTextChatEnabled = payload?.textChatEnabled !== false;

    const voiceChanged = game.tableSettings.voiceEnabled !== nextVoiceEnabled;
    const chatChanged = game.tableSettings.textChatEnabled !== nextTextChatEnabled;
    if (!voiceChanged && !chatChanged) return;

    game.tableSettings.voiceEnabled = nextVoiceEnabled;
    game.tableSettings.textChatEnabled = nextTextChatEnabled;

    if (voiceChanged) {
      logActivity(game, `Table voice ${nextVoiceEnabled ? "enabled" : "disabled"}.`);
    }
    if (chatChanged) {
      logActivity(game, `Table chat ${nextTextChatEnabled ? "enabled" : "disabled"}.`);
    }

    broadcast(game);
  });

  socket.on("setBuyInRules", payload => {
    const game = games[socketToGame[socket.id]];
    if (!game) return;
    const player = game.players.find(p => p.id === socket.id && !p.disconnected);
    if (!player || !isHostPlayer(game, player)) {
      sendError(socket, "Only the room admin can change buy-in rules.");
      return;
    }
    if (game.stage === "ended") {
      sendError(socket, "Cannot change rules after game ended.");
      return;
    }

    const buyIn = Number(payload?.defaultBuyIn);
    game.tableSettings.defaultBuyIn = Number.isFinite(buyIn) && buyIn > 0 ? buyIn : game.tableSettings.defaultBuyIn;
    game.tableSettings.allowRebuy = payload?.allowRebuy !== false;
    const autoEndMinutes = Number(payload?.autoEndWhenAloneMinutes);
    game.tableSettings.autoEndWhenAloneMinutes = Number.isFinite(autoEndMinutes) && autoEndMinutes > 0
      ? autoEndMinutes
      : game.tableSettings.autoEndWhenAloneMinutes;

    logActivity(game, `Admin set default buy-in to ${game.tableSettings.defaultBuyIn} and ${game.tableSettings.allowRebuy ? "allowed" : "disabled"} re-buys.`);
    logActivity(game, `Auto-end after alone for ${game.tableSettings.autoEndWhenAloneMinutes} minute(s).`);
    broadcast(game);
  });

  socket.on("adminAddChips", payload => {
    const game = games[socketToGame[socket.id]];
    if (!game) return;
    const player = game.players.find(p => p.id === socket.id && !p.disconnected);
    if (!player || !isHostPlayer(game, player)) {
      sendError(socket, "Only the room admin can add chips.");
      return;
    }
    if (game.stage === "ended") {
      sendError(socket, "Cannot add chips after game ended.");
      return;
    }

    const targetId = String(payload?.playerId || "").trim();
    const amount = Math.max(1, Math.floor(Number(payload?.amount) || 0));
    const reason = String(payload?.reason || "").trim();
    if (!targetId || amount <= 0) {
      sendError(socket, "Select a player and a positive amount.");
      return;
    }

    const target = game.players.find(p => p.playerId === targetId);
    if (!target) {
      sendError(socket, "Player not found.");
      return;
    }

    game.stats.totalAdminTopUps += amount;
    target.adminTopUps += amount;
    target.totalInjected += amount;

    if (game.stage === "waiting") {
      target.chips += amount;
      logActivity(game, `Admin added ${amount} chips to ${target.name}${reason ? ` (${reason})` : ""}.`);
    } else {
      game.pendingInjections.push({
        playerId: target.playerId,
        amount,
        reason,
        addedAt: Date.now(),
        scheduledForNextHand: true
      });
      logActivity(game, `Admin scheduled ${amount} chips for ${target.name} on next hand${reason ? ` (${reason})` : ""}.`);
    }

    broadcast(game);
  });

  socket.on("approveJoinRequest", payload => {
    const game = games[socketToGame[socket.id]];
    if (!game) return;
    const player = game.players.find(p => p.id === socket.id && !p.disconnected);
    if (!player || !isHostPlayer(game, player)) {
      sendError(socket, "Only the room admin can approve join requests.");
      return;
    }

    const requestId = String(payload?.requestId || "").trim();
    const request = findJoinRequest(game, requestId);
    if (!request) { sendError(socket, "Join request not found."); return; }

    const requesterSocket = io.sockets.sockets.get(request.socketId);
    if (!requesterSocket) {
      removeJoinRequest(game, requestId);
      broadcast(game);
      sendError(socket, "The player is no longer connected.");
      return;
    }

    removeJoinRequest(game, requestId);

    if (request.type === "rejoin") {
      const existing = game.players.find(p => p.playerId === request.playerId);
      if (!existing) {
        sendError(socket, "Original player could not be found.");
        return;
      }

      const oldSocketId = existing.id;
      existing.id = requesterSocket.id;
      existing.name = request.name || existing.name;
      existing.disconnected = false;
      existing.voiceReady = false;
      existing.status = "active";
      existing.reconnectTimer = null;
      if (oldSocketId && socketToGame[oldSocketId]) {
        delete socketToGame[oldSocketId];
      }

      socketToGame[requesterSocket.id] = game.code;
      requesterSocket.join(game.code);
      reassignHostIfNeeded(game);
      requesterSocket.emit("gameJoined", { code: game.code, reconnected: true });
      logActivity(game, `${existing.name} has been approved to rejoin the game.`);
      broadcast(game);
      return;
    }

    const { name, playerId } = request;
    const newPlayer = buildPlayerState(game, requesterSocket, name, playerId);
    if (game.stage !== "waiting") {
      newPlayer.status = "pending";
      newPlayer.folded = true;
      newPlayer.acted = true;
      newPlayer.hand = [];
      newPlayer.role = "";
    }

    game.players.push(newPlayer);
    game.stats.totalBuyIns += newPlayer.initialBuyIn;
    game.stats.totalInjected += newPlayer.initialBuyIn;
    socketToGame[requesterSocket.id] = game.code;
    requesterSocket.join(game.code);
    logActivity(game, `${newPlayer.name} has been approved to join the table.`);
    if (game.stage !== "waiting") {
      requesterSocket.emit("gameJoined", { code: game.code, pendingNextHand: true });
      logActivity(game, `${newPlayer.name} will play when the next hand starts.`);
    } else {
      requesterSocket.emit("gameJoined", { code: game.code });
    }

    broadcast(game);
  });

  socket.on("rejectJoinRequest", payload => {
    const game = games[socketToGame[socket.id]];
    if (!game) return;
    const player = game.players.find(p => p.id === socket.id && !p.disconnected);
    if (!player || !isHostPlayer(game, player)) {
      sendError(socket, "Only the room admin can reject join requests.");
      return;
    }

    const requestId = String(payload?.requestId || "").trim();
    const request = findJoinRequest(game, requestId);
    if (!request) { sendError(socket, "Join request not found."); return; }

    const requesterSocket = io.sockets.sockets.get(request.socketId);
    if (requesterSocket) {
      requesterSocket.emit("joinRequestRejected", {
        message: "Your join request was rejected by the admin."
      });
    }

    removeJoinRequest(game, requestId);
    logActivity(game, `${request.name}'s join request was rejected by the admin.`);
    broadcast(game);
  });

  socket.on("endGame", payload => {
    const game = games[socketToGame[socket.id]];
    if (!game) return;
    const player = game.players.find(p => p.id === socket.id && !p.disconnected);
    if (!player || !isHostPlayer(game, player)) {
      sendError(socket, "Only the room admin can end the game.");
      return;
    }
    endGame(game, String(payload?.reason || "Admin ended the game."));
  });

  socket.on("timeout", () => {
    const game = games[socketToGame[socket.id]];
    if (!game) return;
    if (game.players[game.currentPlayer]?.id === socket.id) {
      game.players[game.currentPlayer].folded = true;
      game.players[game.currentPlayer].acted = true;
      logPlayerAction(game, game.players[game.currentPlayer]?.name || "A player", "timed out and folded");
      nextTurn(game);
    }
  });

  socket.on("action", ({ type, amount }) => {
    const game = games[socketToGame[socket.id]];
    if (!game || game.paused || game.stage === "ended" || !isBettingStage(game)) {
      if (game && game.paused) {
        sendError(socket, "Game is paused. Wait for resume.");
      }
      return;
    }

    const p = game.players[game.currentPlayer];
    if (!p || p.id !== socket.id || !canAct(p)) return;

    if (type === "fold") {
      p.folded = true;
      p.acted = true;
      logPlayerAction(game, p.name, "folds");
    }

    if (type === "check") {
      if (p.bet !== game.currentBet) { sendError(socket, "Cannot check when facing a bet."); return; }
      p.acted = true;
      logPlayerAction(game, p.name, "checks");
    }

    if (type === "call") {
      const paid = postChips(game, p, Math.max(0, game.currentBet - p.bet));
      if (paid > 0) game.lastActionPlayerId = p.id;
      p.acted = true;
      logPlayerAction(game, p.name, `calls ${paid}`);
    }

    if (type === "allin") {
      const allInAmount = p.chips;
      if (allInAmount <= 0) {
        sendError(socket, "You are already all-in.");
        return;
      }

      const paid = postChips(game, p, allInAmount);
      if (paid > 0) game.lastActionPlayerId = p.id;

      const newBet = p.bet;
      const raiseSize = newBet - game.currentBet;
      if (raiseSize > 0) {
        game.currentBet = newBet;
        game.lastAggressorId = p.id;
        if (raiseSize >= game.lastRaiseSize) {
          game.lastRaiseSize = raiseSize;
        }

        game.players.forEach(pl => {
          if (pl.id !== p.id && canAct(pl) && pl.bet < game.currentBet) {
            pl.acted = false;
          }
        });
      }

      p.acted = true;
      logPlayerAction(game, p.name, `goes all in for ${newBet}`);
    }

    if (type === "raise") {
      const requestedRaise = Number(amount);
      if (!Number.isFinite(requestedRaise) || requestedRaise <= 0) { sendError(socket, "Raise amount must be greater than 0."); return; }

      const toCall = Math.max(0, game.currentBet - p.bet);
      if (p.chips <= toCall) { sendError(socket, "Not enough chips to raise."); return; }

      let totalPut = toCall + Math.floor(requestedRaise);
      let isAllIn = false;
      if (totalPut >= p.chips) { totalPut = p.chips; isAllIn = true; }

      const newBet = p.bet + totalPut;
      const raiseSize = newBet - game.currentBet;

      if (!isAllIn && raiseSize < game.lastRaiseSize) { sendError(socket, `Minimum raise is ${game.lastRaiseSize}.`); return; }

      const paid = postChips(game, p, totalPut);
      if (paid > 0) game.lastActionPlayerId = p.id;
      game.currentBet = Math.max(game.currentBet, p.bet);
      game.lastAggressorId = p.id;
      if (raiseSize >= game.lastRaiseSize) game.lastRaiseSize = raiseSize;

      game.players.forEach(pl => {
        if (pl.id !== p.id && canAct(pl) && pl.bet < game.currentBet) pl.acted = false;
      });
      p.acted = true;
      logPlayerAction(game, p.name, `raises to ${p.bet}`);
    }

    if (!["fold", "check", "call", "raise", "allin"].includes(type)) { sendError(socket, "Invalid action."); return; }

    if (countContenders(game) === 1) { resolveUncontestedWin(game); return; }
    nextTurn(game);
  });

  socket.on("revealHand", () => {
    const game = games[socketToGame[socket.id]];
    if (!game || game.stage !== "showdown") return;

    const player = game.players.find(p => p.id === socket.id);
    if (!player || player.folded || !Array.isArray(player.hand) || player.hand.length === 0) return;

    player.showdownRevealed = true;
    logActivity(game, `${player.name} reveals their cards.`);
    broadcast(game);
  });

  socket.on("chatMessage", payload => {
    const game = games[socketToGame[socket.id]];
    if (!game) return;
    if (!game.tableSettings.textChatEnabled) {
      sendError(socket, "Text chat is disabled for this table.");
      return;
    }

    const player = game.players.find(p => p.id === socket.id);
    if (!player) return;

    const text = String(payload?.text || "").trim().replace(/\s+/g, " ");
    if (!text) return;

    game.chatMessages.push({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      playerId: player.playerId,
      name: player.name,
      text: text.slice(0, 160),
      createdAt: Date.now()
    });

    if (game.chatMessages.length > 40) {
      game.chatMessages = game.chatMessages.slice(-40);
    }

    logActivity(game, `${player.name} says: ${text.slice(0, 80)}`);

    broadcast(game);
  });

  socket.on("quickReaction", payload => {
    const game = games[socketToGame[socket.id]];
    if (!game || game.stage === "waiting") return;

    const reactionKey = String(payload?.reactionKey || "").trim().toLowerCase();
    if (!QUICK_REACTION_KEYS.has(reactionKey)) {
      sendError(socket, "Invalid quick reaction.");
      return;
    }

    const player = game.players.find(p => p.id === socket.id && !p.disconnected);
    if (!player) return;

    const now = Date.now();
    if (now - Number(player.lastReactionAt || 0) < QUICK_REACTION_COOLDOWN_MS) {
      return;
    }

    player.lastReactionAt = now;

    io.to(game.code).emit("reactionPlayed", {
      playerId: player.id,
      reactionKey,
      createdAt: now
    });
  });

  // -------- WebRTC P2P Voice Signaling --------
  socket.on("voiceReady", (ack) => {
    const game = games[socketToGame[socket.id]];
    const respond = typeof ack === "function" ? ack : () => {};
    if (!game || !game.tableSettings.voiceEnabled) {
      respond({ ok: false, peers: [] });
      return;
    }
    const player = game.players.find(p => p.id === socket.id);
    if (!player) {
      respond({ ok: false, peers: [] });
      return;
    }

    player.voiceReady = true;
    const readyPeers = game.players
      .filter(p => p.id !== socket.id && !p.disconnected && !!p.voiceReady)
      .map(p => ({ peerId: p.id, name: p.name }));

    respond({ ok: true, peers: readyPeers });

    // Tell all OTHER players in the room that this player is ready for voice
    game.players.forEach(p => {
      if (p.id !== socket.id && !p.disconnected) {
        io.to(p.id).emit("voicePeerJoined", { peerId: socket.id, name: player.name });
      }
    });
    // Tell this player about all existing voice-ready peers
    // (they will initiate offers to each)
  });

  socket.on("voiceOffer", ({ to, offer }) => {
    const game = games[socketToGame[socket.id]];
    if (!game || !game.tableSettings.voiceEnabled) return;
    if (!game.players.some(p => p.id === to)) return;
    io.to(to).emit("voiceOffer", { from: socket.id, offer });
  });

  socket.on("voiceAnswer", ({ to, answer }) => {
    const game = games[socketToGame[socket.id]];
    if (!game || !game.tableSettings.voiceEnabled) return;
    if (!game.players.some(p => p.id === to)) return;
    io.to(to).emit("voiceAnswer", { from: socket.id, answer });
  });

  socket.on("voiceIceCandidate", ({ to, candidate }) => {
    const game = games[socketToGame[socket.id]];
    if (!game || !game.tableSettings.voiceEnabled) return;
    if (!game.players.some(p => p.id === to)) return;
    io.to(to).emit("voiceIceCandidate", { from: socket.id, candidate });
  });

  socket.on("voiceLeave", () => {
    const game = games[socketToGame[socket.id]];
    if (!game) return;
    const player = game.players.find(p => p.id === socket.id);
    if (player) player.voiceReady = false;
    game.players.forEach(p => {
      if (p.id !== socket.id && !p.disconnected) {
        io.to(p.id).emit("voicePeerLeft", { peerId: socket.id });
      }
    });
  });

  socket.on("leave", () => {
    const game = games[socketToGame[socket.id]];
    if (!game) return;
    if (game.stage !== "waiting" && game.stage !== "ended") {
      handlePlayerLeaveRequest(game, socket);
      scheduleAutoEndWhenAlone(game);
    } else {
      handlePlayerExit(game, socket, true);
    }
  });

  socket.on("resumeGame", () => {
    const game = games[socketToGame[socket.id]];
    if (!game) return;
    const player = game.players.find(p => p.id === socket.id && !p.disconnected);
    if (!player) {
      sendError(socket, "Only connected players can resume the game.");
      return;
    }
    const activeHost = game.players.find(p => p.playerId === game.hostPlayerId && !p.disconnected);
    const isHost = !!activeHost && player.playerId === activeHost.playerId;
    if (!isHost) {
      if (!activeHost) {
        const previousHostId = game.hostPlayerId;
        game.hostPlayerId = player.playerId;
        logActivity(game, `${player.name} is now the room admin so the game can resume.`);
      } else {
        sendError(socket, "Only the admin can resume the game.");
        return;
      }
    }
    if (!game.paused) return;
    resumeGame(game);
    broadcast(game);
  });

  socket.on("disconnect", () => {
    const game = games[socketToGame[socket.id]];
    // Notify voice peers about disconnect
    if (game) {
      game.players.forEach(p => {
        if (p.id !== socket.id && !p.disconnected) {
          io.to(p.id).emit("voicePeerLeft", { peerId: socket.id });
        }
      });
    }
    delete socketToGame[socket.id];
    if (!game) return;

    const idx = game.players.findIndex(p => p.id === socket.id);
    if (idx === -1) return;

    const p = game.players[idx];
    p.disconnected = true;
    p.voiceReady = false;

    reassignHostIfNeeded(game);

    if (p.reconnectTimer) {
      clearTimeout(p.reconnectTimer);
      p.reconnectTimer = null;
    }

    p.reconnectTimer = setTimeout(() => {
      removeDisconnectedPlayer(game.code, p.playerId);
    }, RECONNECT_GRACE_MS);

    if (game.stage !== "waiting") {
      p.folded = true;
      p.acted = true;
      p.hand = [];
      p.role = "";
      logActivity(game, `${p.name} disconnected.`);

      if (isBettingStage(game) && countContenders(game) === 1) {
        resolveUncontestedWin(game);
        return;
      }

      if (isBettingStage(game) && idx === game.currentPlayer) {
        nextTurn(game);
        return;
      }
    }

    scheduleAutoEndWhenAlone(game);

    broadcast(game);
  });

});

// -------- BROADCAST --------
function broadcast(game) {
  const publicPlayers = game.players.map(p => ({
    id: p.id,
    playerId: p.playerId,
    name: p.name,
    chips: p.chips,
    hand: p.hand,
    bet: p.bet,
    folded: p.folded,
    allIn: p.allIn,
    acted: p.acted,
    totalBet: p.totalBet,
    disconnected: p.disconnected,
    role: p.role,
    showdownRevealed: !!p.showdownRevealed,
    initialBuyIn: p.initialBuyIn || 0,
    adminTopUps: p.adminTopUps || 0,
    totalInjected: p.totalInjected || 0,
    status: p.status,
    leftSummary: p.leftSummary || null
  }));

  const totalChipsInCirculation = publicPlayers.reduce((sum, p) => sum + (Number(p.chips) || 0), 0);
  const totalBuyIns = game.stats.totalBuyIns || 0;
  const totalAdminTopUps = game.stats.totalAdminTopUps || 0;

  io.to(game.code).emit("state", {
    players: publicPlayers,
    community: game.community,
    pot: game.pot,
    currentPlayer: game.currentPlayer,
    currentBet: game.currentBet,
    stage: game.stage,
    code: game.code,
    hostPlayerId: game.hostPlayerId,
    actionTimer: game.actionTimer,
    minRaiseSize: game.lastRaiseSize,
    lastActionPlayerId: game.lastActionPlayerId,
    lastAggressorId: game.lastAggressorId,
    chatMessages: game.chatMessages,
    activityLog: game.activityLog,
    tableSettings: game.tableSettings,
    paused: game.paused,
    pauseReason: game.pauseReason,
    totalChipsInCirculation,
    totalBuyIns,
    totalAdminTopUps,
    gameEndSummary: game.gameEndSummary,
    pendingJoinRequests: game.pendingJoinRequests.map(r => ({
      requestId: r.requestId,
      type: r.type,
      playerId: r.playerId,
      name: r.name,
      requestedAt: r.requestedAt
    })),
    voiceReady: true,
    voiceRelayReady: hasTurnRelayConfigured(),
    voiceIceServers: getVoiceIceServers()
    ,
    autoEndWhenAloneMinutes: game.tableSettings.autoEndWhenAloneMinutes
  });
}

let activeListener = null;

function startServer(port = 3000) {
  if (activeListener) {
    return activeListener;
  }

  activeListener = server.listen(port);
  activeListener.on("close", () => {
    activeListener = null;
  });

  return activeListener;
}

function clearAllGameState() {
  Object.values(games).forEach(game => {
    if (game.nextHandTimer) {
      clearTimeout(game.nextHandTimer);
      game.nextHandTimer = null;
    }

    game.players.forEach(player => {
      if (player.reconnectTimer) {
        clearTimeout(player.reconnectTimer);
        player.reconnectTimer = null;
      }
    });
  });

  Object.keys(games).forEach(code => {
    delete games[code];
  });

  Object.keys(socketToGame).forEach(socketId => {
    delete socketToGame[socketId];
  });
}

function stopServer() {
  return new Promise(resolve => {
    if (!activeListener) {
      resolve();
      return;
    }

    clearAllGameState();

    io.close(() => {
      if (activeListener) {
        activeListener.close(() => resolve());
      } else {
        resolve();
      }
    });
  });
}

if (require.main === module) {
  const defaultPort = Number(process.env.PORT) || 3000;
  startServer(defaultPort);
}

module.exports = {
  startServer,
  stopServer
};