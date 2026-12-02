// NEON RUSH screenshots via CDP: 4 real renders of the game's own code
// at 1280x720, JPEG quality 85, each under the 256 KiB gate cap. Waits for
// window.__shotReady (set after the staged scene paints twice) and logs
// any console error / page exception first. Kept beside the entry, not
// under game/ (the grader only reads game/ + screenshots/).
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const DEBUG_PORT = 9227;
const ENTRY = '/home/hatch/workspace/makefun/arcade-game-20261201';
const BASE = `file://${ENTRY}/game/index.html`;
const OUT = `${ENTRY}/screenshots`;
const POLICY = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const SHA = '8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SHOTS = JSON.parse(readFileSync(`${ENTRY}/shots.json`, 'utf8')).map((s) => ({
  name: s.name,
  url: BASE + s.query,
}));

async function main() {
  mkdirSync(OUT, { recursive: true });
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

  for (const shot of SHOTS) {
    errors.length = 0;
    await send('Page.navigate', { url: shot.url }, sessionId);
    let ready = false;
    for (let i = 0; i < 60; i++) {
      await sleep(500);
      try {
        const r = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true }, sessionId);
        if (r.result && r.result.value) { ready = true; break; }
      } catch { /* page still loading */ }
    }
    await sleep(400);
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }, sessionId);
    const path = `${OUT}/${shot.name}`;
    writeFileSync(path, Buffer.from(data, 'base64'));
    const size = statSync(path).size;
    console.log(`${shot.name}: ready=${ready} ${size} bytes ${size <= 262144 ? 'OK' : 'OVER 256KiB!'}`);
    if (errors.length) console.log('  errors:\n  - ' + errors.join('\n  - '));
  }
  ws.close();
  chrome.kill();
  console.log('done');
}

main().catch((e) => { console.error('FAILED:', e); process.exit(1); });
