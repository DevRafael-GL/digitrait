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
    `escolherArquivos('arquivo', [await criarFoto('a.png', '#c89878')]); await aguardarAte(() => !$('abrir-baixar').disabled, 8000); return !$('abrir-baixar').disabled`,
  );
  passos.musica = await js(
    `escolherArquivos('arquivo-audio', [criarSom()]); await esperar(1500); preencherCampo('estilo-som', $('estilo-som').options[2].value); preencherCampo('circulo', 60); preencherCampo('corte-inicio', 1); await esperar(300); return [!$('controle-circulo').hidden, $('valor-circulo').textContent, $('valor-corte-inicio').textContent, $('nome-musica').textContent]`,
  );
  passos.temas = await js(
    `const b = [...$('combinacoes').children]; b[1].click(); await esperar(400); const m = b.map(x => x.getAttribute('aria-pressed')); b[0].click(); await esperar(300); return m`,
  );
  passos.pixels = await js(
    `const o = [...$('caracteres').options].find(o => /pixel/i.test(o.text)); preencherCampo('caracteres', o.value, 'change'); await esperar(500); const r = [$('mensagem').disabled, $('colunas').parentElement.hidden, $('opcao-fundo').hidden]; preencherCampo('caracteres', $('caracteres').options[0].value, 'change'); await esperar(300); return r`,
  );
  passos.mensagem = await js(
    `preencherCampo('mensagem', 'oi'); await esperar(400); $('revelar').click(); await esperar(400); const r = [$('local').disabled, $('revelar').disabled]; $('revelar').click(); return r`,
  );
  const r = await js(
    `$('enquadrar').open = true; await esperar(1500); const b = $('tela').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]`,
  );
  await mouse('mouseWheel', r[0], r[1], { deltaX: 0, deltaY: -300 });
  await esperar(300);
  await mouse('mousePressed', r[0], r[1]);
  await mouse('mouseMoved', r[0] + 60, r[1] + 30, { buttons: 1 });
  await mouse('mouseReleased', r[0] + 60, r[1] + 30);
  await esperar(600);
  passos.enquadrar = await js(
    `const v = ['quadro-zoom','quadro-x','quadro-y'].map(i => $(i).value); $('centralizar').click(); $('enquadrar').open = false; return v`,
  );
  passos.texto = await js(
    `$('copiar').click(); await aguardarAte(() => window.__copiado, 8000); return window.__copiado > 100`,
  );
  passos.png = await js(
    `const lig = () => document.querySelectorAll('.painel :is(input,button,select,textarea):disabled').length, a = lig(); $('salvar').click(); await aguardarAte(() => __saidas.includes('digitrait.png')); await esperar(800); return [__saidas.at(-1), a, lig()]`,
  );
  if (!completo) {
    passos.video = await js(
      `$('video').click(); await aguardarAte(() => __saidas.includes('digitrait.mp4'), 50000); await esperar(300); return [__saidas.includes('digitrait.mp4'), $('aviso').textContent]`,
    );
    return passos;
  }
  passos.gif = await js(
    `$('gif').click(); await aguardarAte(() => __saidas.includes('digitrait.gif')); await esperar(800); return [__saidas.at(-1), $('gif').disabled]`,
  );
  passos.video = await js(
    `$('video').click(); await aguardarAte(() => __saidas.includes('digitrait.mp4'), 60000); await esperar(300); return [__saidas.includes('digitrait.mp4'), $('aviso').textContent]`,
  );
  passos.mural =
    await js(`$('abrir-mural').click(); await esperar(800); escolherArquivos('arquivos-mural', [await criarFoto('b.png', '#6fc2b5'), await criarFoto('c.png', '#f08aa8')]); await esperar(1500);
    $('grade-mural').click(); await esperar(300); $('editar-peca').click(); await esperar(400); preencherCampo('brilho-mural', 30); preencherCampo('borda-mural', 50); preencherCampo('cantos-mural', 40); document.querySelector('[data-giro]').click(); await esperar(500);
    const r = [$('valor-brilho-mural').textContent, $('valor-borda').textContent, $('tamanho-mural').value, $('lista-mural').children.length]; $('concluir-editor').click(); $('gerar-mural').click(); await esperar(2500); return [...r, $('janela-mural').open]`);
  passos.tela = await js(
    `$('tela-cheia').click(); await esperar(500); const a = document.body.className; dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await esperar(500); return [a, document.body.className]`,
  );
  passos.baixar = await js(
    `$('abrir-baixar').click(); await esperar(200); const a = $('janela-baixar').open; $('fechar-baixar').click(); return [a, $('janela-baixar').open]`,
  );
  passos.fim = await js('await esperar(800); return lerControles()');
  return passos;
}

async function gravacaoDeTela(p) {
  const js = c => p.js(AJUDAS_DA_PAGINA + c);
  return js(
    `escolherArquivos('arquivo', [await criarFoto('a.png', '#c89878')]); await esperar(1500); preencherCampo('mensagem', 'oi'); await esperar(300); $('video').click(); await aguardarAte(() => __saidas.length, 40000); await esperar(800); return [__saidas[0], $('aviso').textContent, $('video').disabled, $('gif').disabled]`,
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
