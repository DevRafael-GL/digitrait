// Usa botões, música e janelas do site publicado, do novo e do servidor de desenvolvimento, e compara.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PROJETO, servirAsDuasVersoes, esperar, abrirPagina, AJUDAS_DA_PAGINA } from './navegador.mjs';

const vite = await import(pathToFileURL(path.join(PROJETO, 'node_modules/vite/dist/node/index.js')).href);
const servidores = await servirAsDuasVersoes(4174, 4175);
const dev = await vite.createServer({ root: PROJETO, server: { port: 5174, strictPort: true }, logLevel: 'error' });
await dev.listen();

async function roteiro(p, completo) {
  const passos = {},
    js = c => p.js(AJUDAS_DA_PAGINA + c);
  const mouse = (type, x, y, extra = {}) =>
    p.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
  passos.inicio = await js('return lerControles()');
  passos.foto = await js(
    `escolherArquivos('photo-input', [await criarFoto('a.png', '#c89878')]); await aguardarAte(() => !$('open-download').disabled, 8000); return !$('open-download').disabled`,
  );
  passos.musica = await js(
    `escolherArquivos('music-input', [criarSom()]); await esperar(1500); preencherCampo('sound-style', $('sound-style').options[2].value); preencherCampo('circle-size', 60); preencherCampo('clip-start', 1); await esperar(300); return [!$('circle-control').hidden, $('circle-size-value').textContent, $('clip-start-value').textContent, $('music-name').textContent]`,
  );
  passos.temas = await js(
    `const b = [...$('presets').children]; b[1].click(); await esperar(400); const m = b.map(x => x.getAttribute('aria-pressed')); b[0].click(); await esperar(300); return m`,
  );
  passos.pixels = await js(
    `const o = [...$('charset').options].find(o => /pixel/i.test(o.text)); preencherCampo('charset', o.value, 'change'); await esperar(500); const r = [$('message').disabled, $('columns').parentElement.hidden, $('background-option').hidden]; preencherCampo('charset', $('charset').options[0].value, 'change'); await esperar(300); return r`,
  );
  passos.mensagem = await js(
    `preencherCampo('message', 'oi'); await esperar(400); $('reveal').click(); await esperar(400); const r = [$('pick-spot').disabled, $('reveal').disabled]; $('reveal').click(); return r`,
  );
  const r = await js(
    `$('framing').open = true; await esperar(1500); const b = $('canvas').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]`,
  );
  await mouse('mouseWheel', r[0], r[1], { deltaX: 0, deltaY: -300 });
  await esperar(300);
  await mouse('mousePressed', r[0], r[1]);
  await mouse('mouseMoved', r[0] + 60, r[1] + 30, { buttons: 1 });
  await mouse('mouseReleased', r[0] + 60, r[1] + 30);
  await esperar(600);
  passos.enquadrar = await js(
    `const v = ['framing-zoom','framing-x','framing-y'].map(i => $(i).value); $('center-photo').click(); $('framing').open = false; return v`,
  );
  passos.texto = await js(
    `$('copy-text').click(); await aguardarAte(() => window.__copiado, 8000); return window.__copiado > 100`,
  );
  passos.png = await js(
    `const lig = () => todos('.panel :is(input,button,select,textarea):disabled').length, a = lig(); $('save-png').click(); await aguardarAte(() => __saidas.includes('digitrait.png')); await esperar(800); return [__saidas.at(-1), a, lig()]`,
  );
  if (!completo) {
    passos.video = await js(
      `$('save-video').click(); await aguardarAte(() => __saidas.includes('digitrait.mp4'), 50000); await esperar(300); return [__saidas.includes('digitrait.mp4'), $('notice').textContent]`,
    );
    return passos;
  }
  passos.gif = await js(
    `$('save-gif').click(); await aguardarAte(() => __saidas.includes('digitrait.gif')); await esperar(800); return [__saidas.at(-1), $('save-gif').disabled]`,
  );
  passos.video = await js(
    `$('save-video').click(); await aguardarAte(() => __saidas.includes('digitrait.mp4'), 60000); await esperar(300); return [__saidas.includes('digitrait.mp4'), $('notice').textContent]`,
  );
  passos.mural =
    await js(`$('open-mural').click(); await esperar(800); escolherArquivos('mural-input', [await criarFoto('b.png', '#6fc2b5'), await criarFoto('c.png', '#f08aa8')]); await esperar(1500);
    $('mural-grid').click(); await esperar(300); $('edit-piece').click(); await esperar(400); preencherCampo('mural-brightness', 30); preencherCampo('mural-border', 50); preencherCampo('mural-corners', 40); um('[data-rotate]').click(); await esperar(500);
    const r = [$('mural-brightness-value').textContent, $('mural-border-value').textContent, $('mural-size').value, $('mural-list').children.length]; $('finish-edit').click(); $('mural-export').click(); await esperar(2500); return [...r, $('mural-dialog').open]`);
  passos.tela = await js(
    `$('fullscreen-button').click(); await esperar(500); const a = classes(document.body); dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await esperar(500); return [a, classes(document.body)]`,
  );
  passos.baixar = await js(
    `$('open-download').click(); await esperar(200); const a = $('download-dialog').open; $('close-download').click(); return [a, $('download-dialog').open]`,
  );
  passos.fim = await js('await esperar(800); return lerControles()');
  return passos;
}

async function gravacaoDeTela(p) {
  const js = c => p.js(AJUDAS_DA_PAGINA + c);
  return js(
    `escolherArquivos('photo-input', [await criarFoto('a.png', '#c89878')]); await esperar(1500); preencherCampo('message', 'oi'); await esperar(300); $('save-video').click(); await aguardarAte(() => __saidas.length, 40000); await esperar(800); return [__saidas[0], $('notice').textContent, $('save-video').disabled, $('save-gif').disabled]`,
  );
}

const casos = [
  ['antes', 9301, 'http://localhost:4174/', false, p => roteiro(p, true)],
  ['novo', 9302, 'http://localhost:4175/', false, p => roteiro(p, true)],
  ['dev', 9303, 'http://localhost:5174/', false, p => roteiro(p, false)],
  ['gravacao-antes', 9304, 'http://localhost:4174/', true, gravacaoDeTela],
  ['gravacao-novo', 9305, 'http://localhost:4175/', true, gravacaoDeTela],
];
const res = {};
await Promise.all(
  casos.map(async ([nome, porta, url, sem, f]) => {
    let p;
    try {
      p = await abrirPagina(porta, url, sem);
      res[nome] = { passos: await f(p), erros: p.erros };
    } catch (e) {
      res[nome] = { falhou: e.message.split('\n')[0], erros: p?.erros };
    } finally {
      p?.fechar();
    }
  }),
);
for (const [nome, r] of Object.entries(res)) {
  console.log('##', nome, r.falhou ? 'FALHOU: ' + r.falhou : '', 'erros:', JSON.stringify(r.erros));
  for (const [k, v] of Object.entries(r.passos ?? {}))
    if (!['inicio', 'fim'].includes(k)) console.log('  ', k, JSON.stringify(v));
}
for (const k of ['inicio', 'fim']) {
  const a = res.antes?.passos?.[k] ?? [],
    b = res.novo?.passos?.[k] ?? [];
  const dif = [
    ...a.filter(x => !b.includes(x)).map(x => '- ' + x),
    ...b.filter(x => !a.includes(x)).map(x => '+ ' + x),
  ];
  console.log(`estado ${k}: ${a.length} controles, diferenças:`, dif.length ? '\n' + dif.join('\n') : 'nenhuma');
}

const falhou = Object.values(res).some(r => r.falhou || r.erros?.length);
const mudou = ['inicio', 'fim'].some(
  k => JSON.stringify(res.antes?.passos?.[k]) !== JSON.stringify(res.novo?.passos?.[k]),
);
const passosDiferentes = JSON.stringify(res.antes?.passos) !== JSON.stringify(res.novo?.passos);
await Promise.all([...servidores, dev].map(s => s.close())).catch(() => {});
process.exit(falhou || mudou || passosDiferentes ? 1 : 0);
