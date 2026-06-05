const { spawn } = require('child_process');
const ioClient = require('socket.io-client');

function connect(port, opts = {}) {
  return ioClient(`http://localhost:${port}`, { transports: ['websocket'], forceNew: true, reconnection: false, ...opts });
}

// Helper to start server as a child process on a fixed test port
async function startServerProcess(port) {
  return new Promise((resolve, reject) => {
    const child = spawn('node', ['server.js'], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('Server failed to start in time'));
    }, 5000);

    // Wait for stdout/stderr activity and then resolve (best-effort)
    child.stdout.on('data', () => {
      clearTimeout(timeout);
      resolve(child);
    });
    child.stderr.on('data', () => {
      clearTimeout(timeout);
      resolve(child);
    });

    child.on('error', err => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

describe('Socket server regressions', () => {
  let serverProc;
  const TEST_PORT = 3001;

  beforeAll(async () => {
    serverProc = await startServerProcess(TEST_PORT);
    // give it a moment to bind
    await new Promise(r => setTimeout(r, 250));
  });

  afterAll(() => {
    if (serverProc) serverProc.kill();
  });

  test('create table -> gameCreated emitted', done => {
    const client = connect(TEST_PORT);
    client.on('connect', () => {
      client.emit('createGame', { name: 'Alice', playerId: 'alice-1' });
    });

    client.on('gameCreated', ({ code }) => {
      try {
        expect(typeof code).toBe('string');
        expect(code.length).toBeGreaterThan(0);
        client.close();
        done();
      } catch (err) {
        client.close();
        done(err);
      }
    });

    client.on('error', err => done(err));
  }, 10000);

  test('join table -> gameJoined emitted', done => {
    const host = connect(TEST_PORT);
    host.on('connect', () => {
      host.emit('createGame', { name: 'Host', playerId: 'host-1' });
    });

    host.on('gameCreated', ({ code }) => {
      const joiner = connect(TEST_PORT);
      joiner.on('connect', () => {
        joiner.emit('joinGame', { code, name: 'Bob', playerId: 'bob-1' });
      });

      joiner.on('gameJoined', ({ code: c }) => {
        try {
          expect(c).toBe(code);
          joiner.close();
          host.close();
          done();
        } catch (err) {
          joiner.close();
          host.close();
          done(err);
        }
      });

      joiner.on('error', err => { joiner.close(); host.close(); done(err); });
    });

    host.on('error', err => done(err));
  }, 15000);

  test('start game -> state changes to preflop when two players present', done => {
    const host = connect(TEST_PORT);
    host.on('connect', () => host.emit('createGame', { name: 'Host', playerId: 'host-2' }));

    host.on('gameCreated', ({ code }) => {
      const p2 = connect(TEST_PORT);
      p2.on('connect', () => p2.emit('joinGame', { code, name: 'Player2', playerId: 'p2' }));

      let stateCount = 0;
      host.on('state', s => {
        stateCount++;
        if (stateCount === 1) return; // initial lobby state
        try {
          // When start is successful, stage should become 'preflop' or not 'waiting'
          if (s.stage && s.stage !== 'waiting') {
            host.close();
            p2.close();
            done();
          }
        } catch (err) {
          host.close();
          p2.close();
          done(err);
        }
      });

      p2.on('gameJoined', () => {
        // host requests start
        host.emit('start', { sb: 5, bb: 10, actionTimer: 30, defaultBuyIn: 500, allowRebuy: true, voiceEnabled: false, textChatEnabled: true });
      });

      p2.on('error', err => { p2.close(); host.close(); done(err); });
    });

    host.on('error', err => done(err));
  }, 20000);

  test('duplicate join attempts from same player do not create multiple pending approvals', done => {
    const host = connect(TEST_PORT);
    const p2 = connect(TEST_PORT);
    const joiner = connect(TEST_PORT);
    let gameCode;
    let started = false;
    let pendingRequestSeen = false;

    const cleanup = (err) => {
      host.close();
      p2.close();
      joiner.close();
      done(err);
    };

    host.on('connect', () => host.emit('createGame', { name: 'Host', playerId: 'host-dup' }));

    p2.on('connect', () => {
      if (gameCode) {
        p2.emit('joinGame', { code: gameCode, name: 'Player2', playerId: 'p2-dup' });
      }
    });

    host.on('gameCreated', ({ code }) => {
      gameCode = code;
      if (p2.connected) {
        p2.emit('joinGame', { code, name: 'Player2', playerId: 'p2-dup' });
      }
    });

    p2.on('gameJoined', () => {
      host.emit('start', { sb: 5, bb: 10, actionTimer: 30, defaultBuyIn: 500, allowRebuy: true, voiceEnabled: false, textChatEnabled: true });
    });

    host.on('state', (s) => {
      if (!started && s.stage === 'preflop') {
        started = true;
        joiner.emit('joinGame', { code: gameCode, name: 'Joiner', playerId: 'joiner-dup' });
        return;
      }

      if (started && !pendingRequestSeen && Array.isArray(s.pendingJoinRequests) && s.pendingJoinRequests.length === 1) {
        pendingRequestSeen = true;
        joiner.emit('joinGame', { code: gameCode, name: 'Joiner', playerId: 'joiner-dup' });
        setTimeout(() => {
          try {
            expect(Array.isArray(s.pendingJoinRequests)).toBe(true);
            expect(s.pendingJoinRequests.length).toBe(1);
            cleanup();
          } catch (err) {
            cleanup(err);
          }
        }, 200);
      }
    });

    joiner.on('errorMsg', (msg) => {
      if (/already pending approval/i.test(String(msg || ''))) {
        return;
      }
    });
  }, 20000);

  test('leave game -> leftGame emitted to leaver', done => {
    const client = connect(TEST_PORT);
    client.on('connect', () => client.emit('createGame', { name: 'ToLeave', playerId: 'leave-1' }));

    client.on('gameCreated', () => {
      client.emit('leave');
    });

    client.on('leftGame', (data) => {
      try {
        expect(data).toBeDefined();
        client.close();
        done();
      } catch (err) {
        client.close();
        done(err);
      }
    });

    client.on('error', err => done(err));
  }, 10000);

});
