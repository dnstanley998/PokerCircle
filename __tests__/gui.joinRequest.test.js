/**
 * @jest-environment jsdom
 */

const fs = require('fs');
const path = require('path');

const htmlPath = path.resolve(__dirname, '../public/index.html');

describe('Join request GUI behavior', () => {
  beforeEach(() => {
    jest.resetModules();
    document.body.innerHTML = fs.readFileSync(htmlPath, 'utf8');
  });

  test('admin panel is not available at lobby before game starts', () => {
    global.io = jest.fn(() => ({ on: jest.fn(), emit: jest.fn(), id: 'socket-1', close: jest.fn() }));
    const { renderState, setCurrentGameCode } = require('../public/client.js');

    setCurrentGameCode('TESTCODE');

    renderState({
      code: 'TESTCODE',
      stage: 'waiting',
      paused: false,
      hostPlayerId: 'p1',
      currentPlayer: 0,
      actionTimer: 30,
      tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit: null, timeLimitMinutes: null },
      players: [
        { id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: false, folded: false, bet: 0, chips: 1000 }
      ],
      activityLog: [],
      pendingJoinRequests: []
    });

    const adminControls = document.getElementById('adminControls');
    const adminOverlay = document.getElementById('adminPanelOverlay');

    expect(document.body.getAttribute('data-screen')).toBe('lobby');
    expect(adminControls).not.toBeNull();
    expect(adminControls.classList.contains('hidden')).toBe(true);
    expect(adminOverlay.classList.contains('hidden')).toBe(true);
  });

  test('admin can see pending join request and approve button after game started', () => {
    const socketOn = jest.fn();
    global.io = jest.fn(() => ({ on: socketOn, emit: jest.fn(), id: 'socket-1', close: jest.fn() }));
    const { renderState, openAdminPanel, setCurrentGameCode } = require('../public/client.js');

    setCurrentGameCode('TESTCODE');

    renderState({
      code: 'TESTCODE',
      stage: 'preflop',
      paused: false,
      hostPlayerId: 'p1',
      currentPlayer: 0,
      actionTimer: 30,
      tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit: null, timeLimitMinutes: null },
      players: [
        { id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: false, folded: false, bet: 0, chips: 1000 }
      ],
      activityLog: [],
      pendingJoinRequests: [
        { requestId: 'req-1', type: 'new', playerId: 'player-42', name: 'NewPlayer', requestedAt: Date.now() }
      ]
    });

    const adminControls = document.getElementById('adminControls');
    expect(adminControls.classList.contains('hidden')).toBe(false);

    openAdminPanel();

    const adminOverlay = document.getElementById('adminPanelOverlay');
    const pendingRow = adminOverlay.querySelector('.admin-pending-row');
    const requestName = adminOverlay.querySelector('.admin-pending-row strong');

    expect(adminOverlay.classList.contains('hidden')).toBe(false);
    expect(pendingRow).not.toBeNull();
    expect(requestName.textContent).toBe('NewPlayer');
  });

  test('player preference can hide chips breakdown on their own screen', () => {
    const onMock = jest.fn();
    global.io = jest.fn(() => ({ on: onMock, emit: jest.fn(), id: 'socket-1', close: jest.fn() }));
    const { renderState, setCurrentGameCode } = require('../public/client.js');

    setCurrentGameCode('TESTCODE');
    localStorage.setItem('mypokerroom.showChipsBreakdown', '0');

    renderState({
      code: 'TESTCODE',
      stage: 'preflop',
      paused: false,
      hostPlayerId: 'p1',
      currentPlayer: 0,
      actionTimer: 30,
      tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit: null, timeLimitMinutes: null },
      players: [
        { id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: false, folded: false, bet: 0, chips: 1000 }
      ],
      activityLog: [],
      pendingJoinRequests: []
    });

    const chipsBreakdown = document.querySelector('.player .chips-breakdown');
    expect(chipsBreakdown).toBeNull();
  });

  test('push-to-talk button appears on table when voice is enabled', () => {
    const onMock = jest.fn();
    global.io = jest.fn(() => ({ on: onMock, emit: jest.fn(), id: 'socket-1', close: jest.fn() }));
    const { renderState, setCurrentGameCode } = require('../public/client.js');

    setCurrentGameCode('TESTCODE');
    localStorage.setItem('mypokerroom.myVoiceEnabled', '1');
    localStorage.setItem('mypokerroom.pushToTalkKey', 'Space');

    renderState({
      code: 'TESTCODE',
      stage: 'preflop',
      paused: false,
      hostPlayerId: 'p1',
      currentPlayer: 0,
      actionTimer: 30,
      tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit: null, timeLimitMinutes: null, voiceEnabled: true },
      players: [
        { id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: false, folded: false, bet: 0, chips: 1000 }
      ],
      activityLog: [],
      pendingJoinRequests: [],
      voiceReady: false,
      voiceRelayReady: false,
      voiceIceServers: []
    });

    const pushToTalkBtn = document.getElementById('pushToTalkBtn');
    const pushToTalkKeySelect = document.getElementById('pushToTalkKeySelect');

    expect(pushToTalkBtn).not.toBeNull();
    expect(pushToTalkBtn.classList.contains('hidden')).toBe(false);
    expect(pushToTalkKeySelect.value).toBe('Space');
    expect(pushToTalkBtn.title).toContain('Hold Space');
  });

  test('join request pending event notifies player that waiting for admin approval', () => {
    const onMock = jest.fn();
    const emitMock = jest.fn();
    global.io = jest.fn(() => ({ on: onMock, emit: emitMock, id: 'socket-1', close: jest.fn() }));
    const { setCurrentGameCode } = require('../public/client.js');

    setCurrentGameCode('TESTCODE');

    const joinRequestHandler = onMock.mock.calls.find(call => call[0] === 'joinRequestPending')[1];
    expect(typeof joinRequestHandler).toBe('function');

    joinRequestHandler({ message: 'Waiting for Admin approval.' });

    const toast = document.querySelector('.toast');
    expect(toast).not.toBeNull();
    expect(toast.textContent).toBe('Waiting for Admin approval.');
  });
});
