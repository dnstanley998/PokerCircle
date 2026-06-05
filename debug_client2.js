const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', resources: 'usable' });
global.window = dom.window;
global.document = dom.window.document;
global.navigator = dom.window.navigator;
global.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};
global.location = dom.window.location;
global.io = () => ({ on: () => {}, emit: () => {}, id: 'socket-1', close: () => {} });
const client = require('./public/client.js');
const originalCloseAdminPanel = client.closeAdminPanel;
client.closeAdminPanel = () => {
  console.log('client.closeAdminPanel called');
  originalCloseAdminPanel();
  console.log('after originalCloseAdminPanel:', document.getElementById('adminPanelOverlay').className);
};

const originalOpenAdminPanel = client.openAdminPanel;
client.openAdminPanel = () => {
  console.log('client.openAdminPanel called');
  originalOpenAdminPanel();
  console.log('after originalOpenAdminPanel:', document.getElementById('adminPanelOverlay').className);
};

console.log('before overlay classes:', document.getElementById('adminPanelOverlay').className);
client.closeAdminPanel();
console.log('after manual closeAdminPanel:', document.getElementById('adminPanelOverlay').className);
client.openAdminPanel();
console.log('after manual openAdminPanel:', document.getElementById('adminPanelOverlay').className);
client.closeAdminPanel();
console.log('after manual closeAdminPanel2:', document.getElementById('adminPanelOverlay').className);
client.setCurrentGameCode('TEST');
client.renderState({
  code: 'TEST',
  stage: 'waiting',
  paused: false,
  hostPlayerId: 'p1',
  currentPlayer: 0,
  actionTimer: 30,
  tableSettings: { allowRebuy: true, defaultBuyIn: 1000, handLimit:null, timeLimitMinutes:null },
  players: [{ id: 'socket-1', playerId: 'p1', name: 'Admin', disconnected: false, folded: false, bet: 0, chips: 1000 }],
  activityLog: [],
  pendingJoinRequests: []
});
console.log('after screen:', document.body.getAttribute('data-screen'));
console.log('after overlay classes:', document.getElementById('adminPanelOverlay').className);
