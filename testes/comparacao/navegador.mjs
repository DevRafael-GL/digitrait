// Abre o Chrome sem janela e conversa com ele pelo protocolo de depuração (CDP).
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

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

// valores que mudaram de nome: { campo: { novo: antigo } }
const NOMES_ANTIGOS = {
  animacao: {
    none: 'Nenhuma',
    swirl: 'Redemoinho',
    rain: 'Chuva',
    explosion: 'Explosão',
    spiral: 'Espiral',
    wave: 'Onda',
    fromLights: 'Das luzes',
    typing: 'Digitação',
    blocks: 'Blocos',
    converge: 'Encontro',
    decoding: 'Decodificação',
  },
  movimento: {
    none: 'Nenhum',
    flag: 'Bandeira',
    water: 'Água',
    breathe: 'Respirar',
    shine: 'Reflexo',
    relief3d: 'Relevo 3D',
    crest: 'Crista',
    codeRain: 'Chuva de código',
    sparkle: 'Cintilar',
  },
  caracteres: {
    numbers: 'Números',
    binary: '0 e 1',
    letters: 'Letras',
    symbols: 'Símbolos',
    ascii: 'ASCII',
    custom: 'Meu texto',
    pixels: 'Pixels',
  },
  'estilo-som': { pulse: 'Pulso', equalizer: 'Equalizador', rings: 'Anéis' },
};

// funções que os roteiros usam dentro da página
export const AJUDAS_DA_PAGINA = `
const $ = id => document.getElementById(id), esperar = ms => new Promise(r => setTimeout(r, ms));
const aguardarAte = async (f, ms = 40000) => { for (let t = 0; t < ms; t += 200) { if (f()) return true; await esperar(200); } return false; };
// a versão publicada pode usar nomes antigos como valor: os roteiros usam os novos e traduzem aqui
const NOMES_ANTIGOS = ${JSON.stringify(NOMES_ANTIGOS)};
const preencherCampo = (id, valor, ev = 'input') => { const opcoes = [...($(id).options ?? [])]; const antigo = NOMES_ANTIGOS[id]?.[valor]; $(id).value = antigo && !opcoes.some(o => o.value === valor) ? antigo : valor; $(id).dispatchEvent(new Event(ev, { bubbles: true })); };
const valorAtual = e => Object.entries(NOMES_ANTIGOS[e.id] ?? {}).find(([, antigo]) => antigo === e.value)?.[0] ?? e.value;
const escolherArquivos = (id, lista) => { const dt = new DataTransfer(); lista.forEach(f => dt.items.add(f)); $(id).files = dt.files; $(id).dispatchEvent(new Event('change', { bubbles: true })); };
const criarFoto = async (n, cor) => { const c = new OffscreenCanvas(600, 750), x = c.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, 600, 750); x.fillStyle = cor; x.fillRect(80, 120, 380, 500); return new File([await c.convertToBlob()], n, { type: 'image/png' }); };
const criarSom = () => { const t = 8000, n = t * 4, v = new DataView(new ArrayBuffer(44 + n * 2)), s = (p, q) => [...q].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, t, true); v.setUint32(28, t * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(i * .4) * 12000 * (i % 4000 < 2000), true); return new File([v.buffer], 'som.wav', { type: 'audio/wav' }); };
const lerControles = () => [...document.querySelectorAll('[id]')].filter(e => !['aviso','posicao-musica','video-andamento'].includes(e.id)).map(e => [e.id, e.hidden ? 'oculto' : '', e.disabled ? 'desligado' : '', valorAtual(e) ?? '', e.tagName === 'OUTPUT' ? e.textContent : '', e.getAttribute('aria-pressed') ?? ''].join('|'));
`;
