/**
 * @jest-environment jsdom
 */

const fs = require('fs');
const path = require('path');

const htmlPath = path.resolve(__dirname, '../public/index.html');

describe('Resume game GUI', () => {
  beforeEach(() => {
    jest.resetModules();
    document.body.innerHTML = fs.readFileSync(htmlPath, 'utf8');
  });

  test('admin leave opens admin panel and enables resume for the new host', () => {
    global.io = jest.fn(() => ({ id: 'socket-2', emit: jest.fn(), on: jest.fn(), close: jest.fn() }));
    const { renderState, setCurrentGameCode } = require('../public/client.js');

    setCurrentGameCode('TESTCODE');

    const prevState = {
      code: 'TESTCODE',
      stage: 'preflop',
      paused: false,
      hostPlayerId: 'p1',
      currentPlayer: 0,
      actionTimer: 30,
      tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit: null, timeLimitMinutes: null },
      players: [
        { id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: false, folded: false, bet: 0, chips: 1000 },
        { id: 'socket-2', playerId: 'p2', name: 'Player2', disconnected: false, folded: false, bet: 0, chips: 1000 }
      ],
      activityLog: []
    };

    const newState = {
      code: 'TESTCODE',
      stage: 'preflop',
      paused: true,
      pauseReason: 'Admin left the table.',
      hostPlayerId: 'p2',
      currentPlayer: 0,
      actionTimer: 30,
      tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit: null, timeLimitMinutes: null },
      players: [
        { id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: true, folded: true, bet: 0, chips: 1000 },
        { id: 'socket-2', playerId: 'p2', name: 'Player2', disconnected: false, folded: false, bet: 0, chips: 1000 }
      ],
      activityLog: []
    };

    renderState(prevState);
    renderState(newState, { prevState });

    const adminOverlay = document.getElementById('adminPanelOverlay');
    const pauseBanner = document.getElementById('pauseBanner');
    const resumeButton = adminOverlay.querySelector('.admin-panel-actions button:nth-of-type(2)');

    expect(adminOverlay).not.toBeNull();
    expect(adminOverlay.classList.contains('hidden')).toBe(false);
    expect(pauseBanner.classList.contains('hidden')).toBe(false);
    expect(resumeButton.disabled).toBe(false);
  });

  test('non-admin leave keeps resume controls hidden for non-host players', () => {
    global.io = jest.fn(() => ({ id: 'socket-2', emit: jest.fn(), on: jest.fn(), close: jest.fn() }));
    const { renderState, setCurrentGameCode } = require('../public/client.js');

    setCurrentGameCode('TESTCODE');

    const prevState = {
      code: 'TESTCODE',
      stage: 'preflop',
      paused: false,
      hostPlayerId: 'p1',
      currentPlayer: 1,
      actionTimer: 30,
      tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit: null, timeLimitMinutes: null },
      players: [
        { id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: false, folded: false, bet: 0, chips: 1000 },
        { id: 'socket-2', playerId: 'p2', name: 'Player2', disconnected: false, folded: false, bet: 0, chips: 1000 }
      ],
      activityLog: []
    };

    const newState = {
      code: 'TESTCODE',
      stage: 'preflop',
      paused: true,
      pauseReason: 'Player2 left the table.',
      hostPlayerId: 'p1',
      currentPlayer: 1,
      actionTimer: 30,
      tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit: null, timeLimitMinutes: null },
      players: [
        { id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: false, folded: false, bet: 0, chips: 1000 },
        { id: 'socket-2', playerId: 'p2', name: 'Player2', disconnected: true, folded: true, bet: 0, chips: 1000 }
      ],
      activityLog: []
    };

    renderState(prevState);
    renderState(newState, { prevState });

    const adminControls = document.getElementById('adminControls');
    const adminOverlay = document.getElementById('adminPanelOverlay');
    const pauseBanner = document.getElementById('pauseBanner');

    expect(adminControls).not.toBeNull();
    expect(adminControls.classList.contains('hidden')).toBe(true);
    expect(adminOverlay.classList.contains('hidden')).toBe(true);
    expect(pauseBanner.classList.contains('hidden')).toBe(false);
  });

  test('new host receives admin controls when previous admin leaves mid-game', () => {
    global.io = jest.fn(() => ({ id: 'socket-2', emit: jest.fn(), on: jest.fn(), close: jest.fn() }));
    const { renderState, setCurrentGameCode } = require('../public/client.js');

    setCurrentGameCode('TESTCODE');

    const prevState = {
      code: 'TESTCODE',
      stage: 'preflop',
      paused: true,
      pauseReason: 'Admin left the table.',
      hostPlayerId: 'p1',
      currentPlayer: 0,
      actionTimer: 30,
      tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit: null, timeLimitMinutes: null },
      players: [
        { id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: true, folded: true, bet: 0, chips: 1000 },
        { id: 'socket-2', playerId: 'p2', name: 'Player2', disconnected: false, folded: false, bet: 0, chips: 1000 }
      ],
      activityLog: []
    };

    const newState = {
      code: 'TESTCODE',
      stage: 'preflop',
      paused: true,
      pauseReason: 'Admin left the table.',
      hostPlayerId: 'p2',
      currentPlayer: 0,
      actionTimer: 30,
      tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit: null, timeLimitMinutes: null },
      players: [
        { id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: true, folded: true, bet: 0, chips: 1000 },
        { id: 'socket-2', playerId: 'p2', name: 'Player2', disconnected: false, folded: false, bet: 0, chips: 1000 }
      ],
      activityLog: []
    };

    renderState(prevState);
    renderState(newState, { prevState });

    const adminControls = document.getElementById('adminControls');
    const adminOverlay = document.getElementById('adminPanelOverlay');

    expect(adminControls.classList.contains('hidden')).toBe(false);
    expect(adminOverlay.classList.contains('hidden')).toBe(false);
  });

  test('admin panel closes and paused banners hide after resuming the game', () => {
    global.io = jest.fn(() => ({ id: 'socket-1', emit: jest.fn(), on: jest.fn(), close: jest.fn() }));
    const { renderState, setCurrentGameCode, openAdminPanel } = require('../public/client.js');

    setCurrentGameCode('TESTCODE');

    const pausedState = {
      code: 'TESTCODE',
      stage: 'preflop',
      paused: true,
      pauseReason: 'Admin left the table.',
      hostPlayerId: 'p1',
      currentPlayer: 0,
      actionTimer: 30,
      tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit: null, timeLimitMinutes: null },
      players: [
        { id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: false, folded: false, bet: 0, chips: 1000 }
      ],
      activityLog: []
    };

    const resumedState = {
      code: 'TESTCODE',
      stage: 'preflop',
      paused: false,
      pausedReason: null,
      hostPlayerId: 'p1',
      currentPlayer: 0,
      actionTimer: 30,
      tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit: null, timeLimitMinutes: null },
      players: [
        { id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: false, folded: false, bet: 0, chips: 1000 }
      ],
      activityLog: []
    };

    renderState(pausedState);
    openAdminPanel();
    renderState(resumedState, { prevState: pausedState });

    const adminOverlay = document.getElementById('adminPanelOverlay');
    const pauseBanner = document.getElementById('pauseBanner');
    const pauseOverlay = document.getElementById('pauseOverlay');

    expect(adminOverlay.classList.contains('hidden')).toBe(true);
    expect(pauseBanner.classList.contains('hidden')).toBe(true);
    expect(pauseOverlay.classList.contains('hidden')).toBe(true);
  });
});
