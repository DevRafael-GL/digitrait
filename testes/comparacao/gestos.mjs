// Gestos reais de mouse e toque, e os arquivos gerados: compara o publicado ("antes") com o novo.
// Uso: node testes/comparacao/gestos.mjs desktop | celular | arquivos
import crypto from 'node:crypto';
import { servirAsDuasVersoes, esperar, abrirPagina, AJUDAS_DA_PAGINA } from './navegador.mjs';

const modo = process.argv[2];
const h = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);

async function preparar(p) {
  const js = c => p.js(AJUDAS_DA_PAGINA + c);
  await js(
    `window.__blobs = {}; const clicar = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { __blobs[this.download] = fetch(this.href).then(r => r.blob()); __saidas.push(this.download); } else clicar.call(this); };`,
  );
  await js(`escolherArquivos('arquivo', [await criarFoto('a.png', '#c89878')]); await esperar(700);`);
  return js;
}
const ferramentas = (p, js) => {
  const mouse = (type, x, y, extra = {}) =>
    p.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
  const arrastar = async (x, y, dx, dy) => {
    await mouse('mouseMoved', x, y, { button: 'none' });
    await mouse('mousePressed', x, y, { buttons: 1 });
    for (let i = 1; i <= 6; i++) await mouse('mouseMoved', x + (dx * i) / 6, y + (dy * i) / 6, { buttons: 1 });
    await mouse('mouseReleased', x + dx, y + dy);
    await esperar(350);
  };
  const clicar = async (x, y, n = 1) => {
    await mouse('mouseMoved', x, y, { button: 'none' });
    for (let i = 1; i <= n; i++) {
      await mouse('mousePressed', x, y, { clickCount: i });
      await mouse('mouseReleased', x, y, { clickCount: i });
    }
    await esperar(350);
  };
  const roda = async (x, y, deltaY) => {
    await mouse('mouseWheel', x, y, { deltaX: 0, deltaY });
    await esperar(350);
  };
  const tecla = async (key, code, vk) => {
    for (const type of ['keyDown', 'keyUp'])
      await p.cdp('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk });
    await esperar(350);
  };
  const caixa = sel =>
    js(
      `const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x, r.y, r.width, r.height]`,
    );
  const previa = async () => h(await js(`return $('previa-mural').toDataURL()`));
  const tela = async () => h((await p.cdp('Page.captureScreenshot', { format: 'png' })).result.data);
  const botao = async sel => {
    const [x, y, w, a] = await caixa(sel);
    await clicar(x + w / 2, y + a / 2);
  };
  return { mouse, arrastar, clicar, roda, tecla, caixa, previa, tela, botao };
};

async function desktop(p) {
  const js = await preparar(p),
    f = ferramentas(p, js),
    r = {};
  // câmera, sem movimento nem animação para a tela assentar
  await js(`preencherCampo('animacao', 'Nenhuma', 'change'); await esperar(1500)`);
  const [tx, ty, tw, th] = await f.caixa('#tela'),
    cx = tx + tw / 2,
    cy = ty + th / 2;
  r.telaInicial = await f.tela();
  await f.roda(cx, cy, -500);
  await esperar(3500);
  r.zoomRoda = await f.tela();
  await f.arrastar(cx, cy, 120, 80);
  await esperar(3500);
  r.arrasteCamera = await f.tela();
  await f.clicar(cx, cy);
  await esperar(4000);
  r.cliqueVolta = await f.tela();
  await js(`$('reagir').click()`);
  await f.mouse('mouseMoved', cx, cy, { button: 'none' });
  await esperar(3500);
  r.efeitoDoMouse = await f.tela();
  await f.mouse('mouseMoved', 5, 5, { button: 'none' });
  await js(`$('reagir').click(); document.querySelector('[aria-controls] ~ *'); await esperar(3000)`);
  // mensagem: escolher o local clicando no retrato
  await js(
    `$('aba-mensagem')?.click(); preencherCampo('mensagem', 'oi'); await esperar(300); $('local').click(); await esperar(2000)`,
  );
  await f.clicar(cx - 60, cy - 60);
  await esperar(4500);
  r.localEscolhido = [await f.tela(), await js(`return [$('local').textContent, $('revelar').textContent]`)];
  await js(`$('revelar').click(); preencherCampo('mensagem', ''); await esperar(2500)`);
  // arrastar e soltar um arquivo na página
  r.soltarArquivo = await js(
    `const dt = new DataTransfer(); dt.items.add(await criarFoto('z.png', '#6fc2b5')); for (const t of ['dragover', 'drop']) document.body.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true })); await esperar(2500); return $('total').textContent`,
  );
  r.telaSolta = await f.tela();
  // mural
  await js(
    `$('abrir-mural').click(); await esperar(700); escolherArquivos('arquivos-mural', [await criarFoto('b.png', '#f08aa8'), await criarFoto('c.png', '#e8c37a')]); await esperar(1500)`,
  );
  const [mx, my, mw, mh] = await f.caixa('#previa-mural'),
    P = (fx, fy) => [mx + mw * fx, my + mh * fy];
  r.muralInicial = await f.previa();
  await f.arrastar(...P(0.72, 0.72), -50, -30);
  r.moverFoto = await f.previa();
  await f.tecla('ArrowRight', 'ArrowRight', 39);
  await f.tecla('ArrowDown', 'ArrowDown', 40);
  r.moverComSetas = await f.previa();
  const canto = await js(`return +$('tamanho-mural').value`);
  // alça de tamanho: canto inferior direito da foto escolhida, achada pela cor verde-água da marcação
  const alca = await js(
    `const c = $('previa-mural'), x = c.getContext('2d'), dados = x.getImageData(0, 0, c.width, c.height).data; let mx = 0, my = 0, melhor = -1; for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const k = (j * c.width + i) * 4; if (dados[k] === 111 && dados[k+1] === 194 && dados[k+2] === 181 && i + j > melhor) { melhor = i + j; mx = i; my = j; } } return [(mx - 7) / c.width, (my - 7) / c.height]`,
  );
  await f.arrastar(...P(...alca), -45, -45);
  r.redimensionar = [canto, await js(`return +$('tamanho-mural').value`), await f.previa()];
  const mini = async i => {
    const [x, y, w, a] = await f.caixa(`#lista-mural button:nth-child(${i})`);
    return [x + w / 2, y + a / 2, w];
  };
  const [a1x, a1y] = await mini(1),
    [a3x] = await mini(3);
  await f.arrastar(a1x, a1y, a3x - a1x, 0);
  r.reordenarMiniatura = await f.previa();
  await f.botao('#grade-mural');
  r.grade = await f.previa();
  await f.botao('#grade-mural');
  r.desfazerGrade = await f.previa();
  await f.clicar(...P(0.15, 0.15), 2);
  r.duploCliqueAbreEditor = await js(`return !$('editor-mural').hidden`);
  await f.roda(...P(0.5, 0.5), -400);
  r.zoomDaFoto = [await js(`return $('zoom-mural').value`), await f.previa()];
  await f.arrastar(...P(0.4, 0.4), 40, 40);
  r.arrastarFotoNoQuadro = await f.previa();
  for (const [nome, sel] of [
    ['quadro11', '[data-quadro="1"]'],
    ['girar', '[data-giro="90"]'],
    ['espelhar', '[data-espelha]'],
    ['corBorda', '[data-cor-borda="#f08aa8"]'],
  ]) {
    await f.botao(sel);
    await esperar(300);
    r[nome] = await f.previa();
  }
  await js(
    `preencherCampo('saturacao-mural', -60); preencherCampo('temperatura-mural', 40); preencherCampo('esfumado-mural', 40); preencherCampo('endireitar-mural', 10); await esperar(600)`,
  );
  r.ajustes = await f.previa();
  await f.botao('#restaurar-peca');
  r.restaurar = await f.previa();
  await f.tecla('Escape', 'Escape', 27);
  r.escFechaSoEditor = await js(`return [$('editor-mural').hidden, $('janela-mural').open]`);
  await js(`$('lista-mural').children[0].click(); await esperar(300)`);
  await f.botao('#previa-mural');
  await js(`$('previa-mural').focus()`);
  await f.tecla('Delete', 'Delete', 46);
  r.remover = [await js(`return [$('lista-mural').children.length, $('aviso-mural').textContent]`), await f.previa()];
  await f.botao('#aviso-mural button');
  r.desfazerRemocao = [await js(`return $('lista-mural').children.length`), await f.previa()];
  r.soltarNoMural = await js(
    `const dt = new DataTransfer(); dt.items.add(await criarFoto('d.png', '#88aaff')); $('janela-mural').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); await esperar(1200); return $('lista-mural').children.length`,
  );
  await js(`$('fechar-mural').click(); await esperar(500)`);
  // cancelar um vídeo no meio
  r.cancelarVideo = await js(
    `const n = __saidas.length; $('video').click(); await aguardarAte(() => !$('video-andamento').hidden, 5000); await esperar(900); $('video-cancelar').click(); await esperar(2500); return [$('video-andamento').hidden, $('video').disabled, __saidas.length - n, $('aviso').textContent]`,
  );
  return r;
}

async function celular(p) {
  await p.cdp('Emulation.setDeviceMetricsOverride', { width: 375, height: 740, deviceScaleFactor: 2, mobile: true });
  await p.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await p.cdp('Page.reload');
  await esperar(2500);
  const js = await preparar(p),
    f = ferramentas(p, js),
    r = {};
  const dedo = async (x, y, dx, dy) => {
    await p.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 6; i++)
      await p.cdp('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + (dx * i) / 6, y: y + (dy * i) / 6 }],
      });
    await p.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await esperar(400);
  };
  const toque = async sel => {
    const [x, y, w, a] = await f.caixa(sel);
    await dedo(x + w / 2, y + a / 2, 0, 0);
  };
  await js(`preencherCampo('animacao', 'Nenhuma', 'change'); await esperar(2000)`);
  r.retrato = await f.tela();
  r.detalheMaximo = await js(`return [$('colunas').max, $('opcao-mouse').hidden]`);
  await toque('#abrir-mural');
  r.abriuMural = await js(`return $('janela-mural').open`);
  await js(`escolherArquivos('arquivos-mural', [await criarFoto('b.png', '#f08aa8')]); await esperar(1200)`);
  const [mx, my, mw, mh] = await f.caixa('#previa-mural');
  r.mural = await f.previa();
  await dedo(mx + mw * 0.3, my + mh * 0.3, 40, 30);
  r.arrastarComDedo = await f.previa();
  await toque('#editar-peca');
  r.editor = [await js(`return !$('editor-mural').hidden`), await f.tela()];
  await toque('[data-aba="cor"]');
  await js(`preencherCampo('brilho-mural', 35); await esperar(500)`);
  r.abaAjustes = [await f.tela(), await f.previa()];
  await toque('#cancelar-editor');
  r.cancelar = [await js(`return $('editor-mural').hidden`), await f.previa()];
  await toque('#gerar-mural');
  await esperar(2500);
  r.gerado = [await js(`return [$('janela-mural').open, $('total').textContent]`), await f.tela()];
  return r;
}

async function arquivosGerados(p) {
  const js = await preparar(p),
    r = {};
  const blob = async nome =>
    js(
      `const b = await __blobs['${nome}']; return await new Promise(ok => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1]); l.readAsDataURL(b); })`,
    );
  await js(
    `preencherCampo('animacao', 'Nenhuma', 'change'); await esperar(800); $('salvar').click(); await aguardarAte(() => __saidas.includes('digitrait.png')); await esperar(800)`,
  );
  r.png = await blob('digitrait.png');
  await js(
    `preencherCampo('animacao', 'Redemoinho', 'change'); $('gif').click(); await aguardarAte(() => __saidas.includes('digitrait.gif'), 60000); await esperar(800)`,
  );
  r.gif = await blob('digitrait.gif');
  await js(
    `escolherArquivos('arquivo-audio', [criarSom()]); await esperar(1500); preencherCampo('estilo-som', $('estilo-som').options[2].value); preencherCampo('duracao-video', 'trecho', 'change'); await esperar(400); $('video').click(); await aguardarAte(() => __saidas.includes('digitrait.mp4'), 60000); await esperar(500)`,
  );
  r.mp4 = await blob('digitrait.mp4');
  return r;
}

// compara dois vídeos quadro a quadro, na própria página
const compararVideos = (a, b) => `
  const abrirV = async d => { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(await (await fetch('data:video/mp4;base64,' + d)).blob()); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; }); return v; };
  const [va, vb] = [await abrirV('${a}'), await abrirV('${b}')];
  const quadro = async (v, t) => { await new Promise(ok => { v.onseeked = ok; v.currentTime = t; }); const c = new OffscreenCanvas(270, 340), x = c.getContext('2d'); x.drawImage(v, 0, 0, 270, 340); return x.getImageData(0, 0, 270, 340).data; };
  const medidas = [];
  for (const t of [0.5, 2, 3.5, 5, 6.2]) { const p = await quadro(va, t), q = await quadro(vb, t); let s = 0, luz = 0; for (let i = 0; i < p.length; i += 4) for (let c = 0; c < 3; c++) { s += Math.abs(p[i+c] - q[i+c]); luz += p[i+c]; } medidas.push([t, +(s / (270*340*3)).toFixed(3), Math.round(luz / (270*340*3))]); }
  return { tamanho: [va.videoWidth, va.videoHeight, vb.videoWidth, vb.videoHeight], duracao: [va.duration, vb.duration], 'instante, diferença média (0-255), brilho': medidas };`;

const funcao = { desktop, celular, arquivos: arquivosGerados }[modo];
const inicio = { desktop: 9311, celular: 9321, arquivos: 9331 }[modo];
const portas = { desktop: [4184, 4185], celular: [4194, 4195], arquivos: [4204, 4205] }[modo];
const abertos = await servirAsDuasVersoes(...portas);
const res = {},
  paginas = {};
let diferencas = 0;
await Promise.all(
  [
    ['antes', portas[0]],
    ['novo', portas[1]],
  ].map(async ([nome, porta], i) => {
    const p = (paginas[nome] = await abrirPagina(inicio + i, `http://localhost:${porta}/`));
    try {
      res[nome] = { r: await funcao(p), erros: p.erros };
    } catch (e) {
      res[nome] = { r: {}, falhou: e.message.split('\n')[0], erros: p.erros };
    }
  }),
);
const a = res.antes,
  b = res.novo;
console.log(
  `== ${modo} == erros antes: ${JSON.stringify(a.erros)} ${a.falhou ?? ''} | novo: ${JSON.stringify(b.erros)} ${b.falhou ?? ''}`,
);
for (const k of new Set([...Object.keys(a.r), ...Object.keys(b.r)])) {
  const x = JSON.stringify(a.r[k]),
    y = JSON.stringify(b.r[k]);
  if (x !== y) diferencas++;
  if (modo === 'arquivos')
    console.log(
      k,
      x === y ? 'IDÊNTICO byte a byte' : 'difere',
      Math.round((a.r[k]?.length ?? 0) * 0.75),
      Math.round((b.r[k]?.length ?? 0) * 0.75),
      'bytes',
    );
  else console.log(x === y ? 'igual ' : 'DIFERE', k, x === y ? (x.length < 90 ? x : '') : `antes=${x} novo=${y}`);
}
if (modo === 'arquivos' && a.r.mp4 && b.r.mp4 && a.r.mp4 !== b.r.mp4)
  console.log(JSON.stringify(await paginas.novo.js(compararVideos(a.r.mp4, b.r.mp4))));
for (const p of Object.values(paginas)) p.fechar();
await Promise.all(abertos.map(s => s.close())).catch(() => {});
process.exit(diferencas || a.falhou || b.falhou || a.erros.length || b.erros.length ? 1 : 0);
