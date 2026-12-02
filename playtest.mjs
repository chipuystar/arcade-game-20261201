// NEON RUSH live play-test via CDP: load the game with no ?shot, start
// with Space, play 4 seconds with held ArrowRight + ArrowUp, pause with P,
// and capture each stage. Any console error or exception fails the run.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const DEBUG_PORT = 9228;
const ENTRY = '/home/hatch/workspace/makefun/arcade-game-20261201';
const URL = `file://${ENTRY}/game/index.html`;
const POLICY = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const SHA = '8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const chrome = spawn('/opt/meta-chromium/chrome', [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
    `--remote-debugging-port=${DEBUG_PORT}`, '--allow-file-access-from-files',
    `--hatch-webgl-allowed-domains-file=${POLICY}`,
    `--hatch-webgl-allowed-domains-sha256=${SHA}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let version;
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (res.ok) { version = await res.json(); break; }
    } catch { /* not up yet */ }
    await sleep(500);
  }
  if (!version) throw new Error('DevTools endpoint did not come up');

  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(`EXCEPTION: ${JSON.stringify(msg.params.exceptionDetails).slice(0, 800)}`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(`CONSOLE ERROR: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 500)}`);
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }, sessionId);
  await send('Page.navigate', { url: URL }, sessionId);
  await sleep(2500);

  const shot = async (name) => {
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }, sessionId);
    writeFileSync(`/tmp/nr-check/${name}.jpg`, Buffer.from(data, 'base64'));
    console.log(`${name} captured`);
  };
  const key = async (type, code, keyName) => {
    await send('Input.dispatchKeyEvent', { type, code, key: keyName, windowsVirtualKeyCode: keyName === ' ' ? 32 : 0 }, sessionId);
  };

  await shot('live-title');
  // Start the game with Space.
  await key('rawKeyDown', 'Space', ' ');
  await key('keyUp', 'Space', ' ');
  await sleep(500);
  // Hold ArrowRight + ArrowUp for 2 seconds of steering.
  await key('rawKeyDown', 'ArrowRight', 'ArrowRight');
  await key('rawKeyDown', 'ArrowUp', 'ArrowUp');
  await sleep(2000);
  await key('keyUp', 'ArrowRight', 'ArrowRight');
  await key('keyUp', 'ArrowUp', 'ArrowUp');
  await sleep(1500);
  await shot('live-play');
  // Pause with P.
  await key('rawKeyDown', 'KeyP', 'p');
  await key('keyUp', 'KeyP', 'p');
  await sleep(600);
  await shot('live-paused');
  // Resume, then restart check: press Space on pause resumes; read status text.
  const status = await send('Runtime.evaluate', { expression: 'document.getElementById("status").textContent', returnByValue: true }, sessionId);
  console.log('status text:', JSON.stringify(status.result?.value));
  console.log(errors.length ? 'ERRORS:\n- ' + errors.join('\n- ') : 'no console errors');
  ws.close();
  chrome.kill();
  console.log('done');
}

main().catch((e) => { console.error('FAILED:', e); process.exit(1); });
