// Abre o Chrome sem janela e conversa com ele pelo protocolo de depuração (CDP).
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const PROJECT_ROOT = path.resolve(import.meta.dirname, '../..');
export const TEMP_DIR = path.join(os.tmpdir(), 'digitrait-comparacao');
export const PUBLISHED_DIR = path.join(TEMP_DIR, 'publicado'); // preparado por compare.mjs
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const vite = await import(pathToFileURL(path.join(PROJECT_ROOT, 'node_modules/vite/dist/node/index.js')).href);

// o site publicado em uma porta e o compilado agora (dist/) em outra
export const serveBothVersions = (publishedPort, newPort) =>
  Promise.all(
    [
      [publishedPort, PUBLISHED_DIR],
      [newPort, path.join(PROJECT_ROOT, 'dist')],
    ].map(([port, outDir]) =>
      vite.preview({
        root: PROJECT_ROOT,
        configFile: false,
        base: './',
        build: { outDir },
        preview: { port: port, strictPort: true },
        logLevel: 'error',
      }),
    ),
  );

export const wait = ms => new Promise(ok => setTimeout(ok, ms));

export async function openPage(port, url, withoutEncoder) {
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${TEMP_DIR}/perfil-${port}`,
      '--window-size=1280,800',
      '--autoplay-policy=no-user-gesture-required',
      '--no-first-run',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await wait(200);
    try {
      target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(a => a.type === 'page');
    } catch {
      // o Chrome ainda está abrindo
    }
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(ok => {
    ws.onopen = ok;
  });
  let n = 0;
  const pending = {},
    errors = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) pending[m.id]?.(m);
    if (m.method === 'Runtime.exceptionThrown')
      errors.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type))
      errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  };
  const cdp = (method, params = {}) =>
    new Promise(ok => {
      pending[++n] = ok;
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: `
    let s = 1; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;
    window.__downloads = []; const originalClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.download) __downloads.push(this.download); else originalClick.call(this); };
    navigator.clipboard.writeText = async t => { window.__copied = t.length; };
    ${withoutEncoder ? 'delete window.VideoEncoder;' : ''}`,
  });
  await cdp('Page.navigate', { url });
  await wait(2500);
  const js = async code => {
    const r = (
      await cdp('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true })
    ).result;
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? 'erro');
    return r.result.value;
  };
  return {
    cdp,
    js,
    errors,
    close: () => {
      ws.close();
      chrome.kill();
    },
  };
}

// funções que os roteiros usam dentro da página
export const PAGE_HELPERS = `
const $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms));
const one = s => document.querySelector(s), all = s => document.querySelectorAll(s);
const classNames = e => [...e.classList].join(' ');
const waitFor = async (f, ms = 40000) => { for (let t = 0; t < ms; t += 200) { if (f()) return true; await wait(200); } return false; };
const fillField = (id, value, ev = 'input') => { $(id).value = value; if ($(id).options && $(id).selectedIndex < 0) throw Error('opção inexistente em ' + id + ': ' + value); $(id).dispatchEvent(new Event(ev, { bubbles: true })); };
const chooseFiles = (id, files) => { const dt = new DataTransfer(); files.forEach(f => dt.items.add(f)); $(id).files = dt.files; $(id).dispatchEvent(new Event('change', { bubbles: true })); };
const createPhoto = async (n, color) => { const c = new OffscreenCanvas(600, 750), x = c.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, 600, 750); x.fillStyle = color; x.fillRect(80, 120, 380, 500); return new File([await c.convertToBlob()], n, { type: 'image/png' }); };
const createSound = () => { const t = 8000, n = t * 4, v = new DataView(new ArrayBuffer(44 + n * 2)), s = (p, q) => [...q].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, t, true); v.setUint32(28, t * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(i * .4) * 12000 * (i % 4000 < 2000), true); return new File([v.buffer], 'som.wav', { type: 'audio/wav' }); };
const readControls = () => [...document.querySelectorAll('[id]')].map(e => [e, e.id]).filter(([, id]) => !['notice','music-position','video-status'].includes(id)).map(([e, id]) => [id, e.hidden ? 'oculto' : '', e.disabled ? 'desligado' : '', e.value ?? '', e.tagName === 'OUTPUT' ? e.textContent : '', e.getAttribute('aria-pressed') ?? ''].join('|'));
`;
