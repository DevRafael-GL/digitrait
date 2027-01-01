// Abre o Chrome sem janela e conversa com ele pelo protocolo de depuração (CDP).
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as NOMES from './nomesAntigos.mjs';

export const PROJETO = path.resolve(import.meta.dirname, '../..');
export const PASTA_TEMPORARIA = path.join(os.tmpdir(), 'digitrait-comparacao');
export const PUBLICADO = path.join(PASTA_TEMPORARIA, 'publicado'); // preparado por comparar.mjs
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const vite = await import(pathToFileURL(path.join(PROJETO, 'node_modules/vite/dist/node/index.js')).href);

// o site publicado em uma porta e o compilado agora (dist/) em outra
export const servirAsDuasVersoes = (portaDoPublicado, portaDoNovo) =>
  Promise.all(
    [
      [portaDoPublicado, PUBLICADO],
      [portaDoNovo, path.join(PROJETO, 'dist')],
    ].map(([porta, outDir]) =>
      vite.preview({
        root: PROJETO,
        configFile: false,
        base: './',
        build: { outDir },
        preview: { port: porta, strictPort: true },
        logLevel: 'error',
      }),
    ),
  );

export const esperar = ms => new Promise(ok => setTimeout(ok, ms));

export async function abrirPagina(porta, url, semCompressor) {
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${porta}`,
      `--user-data-dir=${PASTA_TEMPORARIA}/perfil-${porta}`,
      '--window-size=1280,800',
      '--autoplay-policy=no-user-gesture-required',
      '--no-first-run',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let alvo;
  for (let i = 0; i < 50 && !alvo; i++) {
    await esperar(200);
    try {
      alvo = (await (await fetch(`http://127.0.0.1:${porta}/json`)).json()).find(a => a.type === 'page');
    } catch {
      // o Chrome ainda está abrindo
    }
  }
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise(ok => {
    ws.onopen = ok;
  });
  let n = 0;
  const pendentes = {},
    erros = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) pendentes[m.id]?.(m);
    if (m.method === 'Runtime.exceptionThrown')
      erros.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type))
      erros.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  };
  const cdp = (method, params = {}) =>
    new Promise(ok => {
      pendentes[++n] = ok;
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: `
    let s = 1; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;
    window.__saidas = []; const clicar = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.download) __saidas.push(this.download); else clicar.call(this); };
    navigator.clipboard.writeText = async t => { window.__copiado = t.length; };
    ${semCompressor ? 'delete window.VideoEncoder;' : ''}`,
  });
  await cdp('Page.navigate', { url });
  await esperar(2500);
  const js = async codigo => {
    const r = (
      await cdp('Runtime.evaluate', { expression: `(async()=>{${codigo}})()`, awaitPromise: true, returnByValue: true })
    ).result;
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? 'erro');
    return r.result.value;
  };
  return {
    cdp,
    js,
    erros,
    fechar: () => {
      ws.close();
      chrome.kill();
    },
  };
}

// funções que os roteiros usam dentro da página. Eles usam só os nomes novos; se a versão
// aberta for a antiga (a publicada), as ajudas traduzem para os nomes dela
export const AJUDAS_DA_PAGINA = `
const N = ${JSON.stringify(NOMES)};
const ANTIGA = !!document.getElementById('tela');
const ver = (tabela, nome) => (ANTIGA && tabela && Object.hasOwn(tabela, nome) ? tabela[nome] : nome);
const $ = id => document.getElementById(ver(N.IDS, id)), esperar = ms => new Promise(r => setTimeout(r, ms));
const seletor = s => s
  .replace(/\\[(data-[a-z-]+)(="([^"]*)")?\\]/g, (x, a, igual, v) => '[' + ver(N.ATRIBUTOS, a) + (igual ? '="' + (a === 'data-tab' ? ver(N.VALORES_DE_DADOS.ferramenta, v) : v) + '"' : '') + ']')
  .replace(/([.#])([a-zA-Z][\\w-]*)/g, (x, p, nome) => p + ver(p === '.' ? N.CLASSES : N.IDS, nome));
const um = s => document.querySelector(seletor(s)), todos = s => document.querySelectorAll(seletor(s));
const novoDe = (tabela, nome) => (ANTIGA ? (Object.entries(tabela).find(([, antigo]) => antigo === nome)?.[0] ?? nome) : nome);
const classes = e => [...e.classList].map(c => novoDe(N.CLASSES, c)).join(' ');
const aguardarAte = async (f, ms = 40000) => { for (let t = 0; t < ms; t += 200) { if (f()) return true; await esperar(200); } return false; };
const preencherCampo = (id, valor, ev = 'input') => { const opcoes = [...($(id).options ?? [])]; const antigo = ver(N.VALORES[id], valor); $(id).value = opcoes.some(o => o.value === valor) ? valor : antigo; if ($(id).options && $(id).selectedIndex < 0) throw Error('opção inexistente em ' + id + ': ' + valor); $(id).dispatchEvent(new Event(ev, { bubbles: true })); };
const valorAtual = (e, id) => novoDe(N.VALORES[id] ?? {}, e.value);
const escolherArquivos = (id, lista) => { const dt = new DataTransfer(); lista.forEach(f => dt.items.add(f)); $(id).files = dt.files; $(id).dispatchEvent(new Event('change', { bubbles: true })); };
const criarFoto = async (n, cor) => { const c = new OffscreenCanvas(600, 750), x = c.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, 600, 750); x.fillStyle = cor; x.fillRect(80, 120, 380, 500); return new File([await c.convertToBlob()], n, { type: 'image/png' }); };
const criarSom = () => { const t = 8000, n = t * 4, v = new DataView(new ArrayBuffer(44 + n * 2)), s = (p, q) => [...q].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, t, true); v.setUint32(28, t * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(i * .4) * 12000 * (i % 4000 < 2000), true); return new File([v.buffer], 'som.wav', { type: 'audio/wav' }); };
const lerControles = () => [...document.querySelectorAll('[id]')].map(e => [e, novoDe(N.IDS, e.id)]).filter(([, id]) => !['notice','music-position','video-status'].includes(id)).map(([e, id]) => [id, e.hidden ? 'oculto' : '', e.disabled ? 'desligado' : '', valorAtual(e, id) ?? '', e.tagName === 'OUTPUT' ? e.textContent : '', e.getAttribute('aria-pressed') ?? ''].join('|'));
`;
