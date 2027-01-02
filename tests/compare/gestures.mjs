// Gestos reais de mouse e toque, e os arquivos gerados: compara o publicado ("antes") com o novo.
// Uso: node tests/compare/gestures.mjs desktop | celular | arquivos
import crypto from 'node:crypto';
import { serveBothVersions, wait, openPage, PAGE_HELPERS } from './browser.mjs';

const mode = process.argv[2];
const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);

async function prepare(p) {
  const js = c => p.js(PAGE_HELPERS + c);
  await js(
    `window.__blobs = {}; const originalClick = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { __blobs[this.download] = fetch(this.href).then(r => r.blob()); __downloads.push(this.download); } else originalClick.call(this); };`,
  );
  await js(`chooseFiles('photo-input', [await createPhoto('a.png', '#c89878')]); await wait(700);`);
  return js;
}
const createTools = (p, js) => {
  const mouse = (type, x, y, extra = {}) =>
    p.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
  const drag = async (x, y, dx, dy) => {
    await mouse('mouseMoved', x, y, { button: 'none' });
    await mouse('mousePressed', x, y, { buttons: 1 });
    for (let i = 1; i <= 6; i++) await mouse('mouseMoved', x + (dx * i) / 6, y + (dy * i) / 6, { buttons: 1 });
    await mouse('mouseReleased', x + dx, y + dy);
    await wait(350);
  };
  const click = async (x, y, n = 1) => {
    await mouse('mouseMoved', x, y, { button: 'none' });
    for (let i = 1; i <= n; i++) {
      await mouse('mousePressed', x, y, { clickCount: i });
      await mouse('mouseReleased', x, y, { clickCount: i });
    }
    await wait(350);
  };
  const wheel = async (x, y, deltaY) => {
    await mouse('mouseWheel', x, y, { deltaX: 0, deltaY });
    await wait(350);
  };
  const pressKey = async (key, code, vk) => {
    for (const type of ['keyDown', 'keyUp'])
      await p.cdp('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk });
    await wait(350);
  };
  const boundingBox = sel =>
    js(`const r = one(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x, r.y, r.width, r.height]`);
  const previewHash = async () => hash(await js(`return $('mural-preview').toDataURL()`));
  const screenHash = async () => hash((await p.cdp('Page.captureScreenshot', { format: 'png' })).result.data);
  const clickElement = async sel => {
    const [x, y, w, a] = await boundingBox(sel);
    await click(x + w / 2, y + a / 2);
  };
  return { mouse, drag, click, wheel, pressKey, boundingBox, previewHash, screenHash, clickElement };
};

async function runDesktop(p) {
  const js = await prepare(p),
    f = createTools(p, js),
    r = {};
  // câmera, sem movimento nem animação para a tela assentar
  await js(`fillField('animation', 'none', 'change'); await wait(1500)`);
  const [tx, ty, tw, th] = await f.boundingBox('#canvas'),
    cx = tx + tw / 2,
    cy = ty + th / 2;
  r.telaInicial = await f.screenHash();
  await f.wheel(cx, cy, -500);
  await wait(3500);
  r.zoomRoda = await f.screenHash();
  await f.drag(cx, cy, 120, 80);
  await wait(3500);
  r.arrasteCamera = await f.screenHash();
  await f.click(cx, cy);
  await wait(4000);
  r.cliqueVolta = await f.screenHash();
  await js(`$('react-to-mouse').click()`);
  await f.mouse('mouseMoved', cx, cy, { button: 'none' });
  await wait(3500);
  r.efeitoDoMouse = await f.screenHash();
  await f.mouse('mouseMoved', 5, 5, { button: 'none' });
  await js(`$('react-to-mouse').click(); await wait(3000)`);
  // mensagem: escolher o local clicando no retrato
  await js(
    `$('tab-message').click(); fillField('message', 'oi'); await wait(300); $('pick-spot').click(); await wait(2000)`,
  );
  await f.click(cx - 60, cy - 60);
  await wait(4500);
  r.localEscolhido = [await f.screenHash(), await js(`return [$('pick-spot').textContent, $('reveal').textContent]`)];
  await js(`$('reveal').click(); fillField('message', ''); await wait(2500)`);
  // arrastar e soltar um arquivo na página
  r.soltarArquivo = await js(
    `const dt = new DataTransfer(); dt.items.add(await createPhoto('z.png', '#6fc2b5')); for (const t of ['dragover', 'drop']) document.body.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true })); await wait(2500); return $('total').textContent`,
  );
  r.telaSolta = await f.screenHash();
  // mural
  await js(
    `$('open-mural').click(); await wait(700); chooseFiles('mural-input', [await createPhoto('b.png', '#f08aa8'), await createPhoto('c.png', '#e8c37a')]); await wait(1500)`,
  );
  const [mx, my, mw, mh] = await f.boundingBox('#mural-preview'),
    P = (fx, fy) => [mx + mw * fx, my + mh * fy];
  r.muralInicial = await f.previewHash();
  await f.drag(...P(0.72, 0.72), -50, -30);
  r.moverFoto = await f.previewHash();
  await f.pressKey('ArrowRight', 'ArrowRight', 39);
  await f.pressKey('ArrowDown', 'ArrowDown', 40);
  r.moverComSetas = await f.previewHash();
  const initialSize = await js(`return +$('mural-size').value`);
  // alça de tamanho: canto inferior direito da foto escolhida, achada pela cor verde-água da marcação
  const handle = await js(
    `const c = $('mural-preview'), x = c.getContext('2d'), pixels = x.getImageData(0, 0, c.width, c.height).data; let mx = 0, my = 0, best = -1; for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const k = (j * c.width + i) * 4; if (pixels[k] === 111 && pixels[k+1] === 194 && pixels[k+2] === 181 && i + j > best) { best = i + j; mx = i; my = j; } } return [(mx - 7) / c.width, (my - 7) / c.height]`,
  );
  await f.drag(...P(...handle), -45, -45);
  r.redimensionar = [initialSize, await js(`return +$('mural-size').value`), await f.previewHash()];
  const thumbnail = async i => {
    const [x, y, w, a] = await f.boundingBox(`#mural-list button:nth-child(${i})`);
    return [x + w / 2, y + a / 2, w];
  };
  const [a1x, a1y] = await thumbnail(1),
    [a3x] = await thumbnail(3);
  await f.drag(a1x, a1y, a3x - a1x, 0);
  r.reordenarMiniatura = await f.previewHash();
  await f.clickElement('#mural-grid');
  r.grade = await f.previewHash();
  await f.clickElement('#mural-grid');
  r.desfazerGrade = await f.previewHash();
  await f.click(...P(0.15, 0.15), 2);
  r.duploCliqueAbreEditor = await js(`return !$('mural-editor').hidden`);
  await f.wheel(...P(0.5, 0.5), -400);
  r.zoomDaFoto = [await js(`return $('mural-zoom').value`), await f.previewHash()];
  await f.drag(...P(0.4, 0.4), 40, 40);
  r.arrastarFotoNoQuadro = await f.previewHash();
  for (const [name, sel] of [
    ['quadro11', '[data-ratio="1"]'],
    ['girar', '[data-rotate="90"]'],
    ['espelhar', '[data-mirror]'],
    ['corBorda', '[data-border-color="#f08aa8"]'],
  ]) {
    await f.clickElement(sel);
    await wait(300);
    r[name] = await f.previewHash();
  }
  await js(
    `fillField('mural-saturation', -60); fillField('mural-temperature', 40); fillField('mural-feather', 40); fillField('mural-straighten', 10); await wait(600)`,
  );
  r.ajustes = await f.previewHash();
  await f.clickElement('#restore-piece');
  r.restaurar = await f.previewHash();
  await f.pressKey('Escape', 'Escape', 27);
  r.escFechaSoEditor = await js(`return [$('mural-editor').hidden, $('mural-dialog').open]`);
  await js(`$('mural-list').children[0].click(); await wait(300)`);
  await f.clickElement('#mural-preview');
  await js(`$('mural-preview').focus()`);
  await f.pressKey('Delete', 'Delete', 46);
  r.remover = [
    await js(`return [$('mural-list').children.length, $('mural-notice').textContent]`),
    await f.previewHash(),
  ];
  await f.clickElement('#mural-notice button');
  r.desfazerRemocao = [await js(`return $('mural-list').children.length`), await f.previewHash()];
  r.soltarNoMural = await js(
    `const dt = new DataTransfer(); dt.items.add(await createPhoto('d.png', '#88aaff')); $('mural-dialog').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); await wait(1200); return $('mural-list').children.length`,
  );
  await js(`$('close-mural').click(); await wait(500)`);
  // cancelar um vídeo no meio
  r.cancelarVideo = await js(
    `const n = __downloads.length; $('save-video').click(); await waitFor(() => !$('video-status').hidden, 5000); await wait(900); $('video-cancel').click(); await wait(2500); return [$('video-status').hidden, $('save-video').disabled, __downloads.length - n, $('notice').textContent]`,
  );
  return r;
}

async function runMobile(p) {
  await p.cdp('Emulation.setDeviceMetricsOverride', { width: 375, height: 740, deviceScaleFactor: 2, mobile: true });
  await p.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await p.cdp('Page.reload');
  await wait(2500);
  const js = await prepare(p),
    f = createTools(p, js),
    r = {};
  const swipe = async (x, y, dx, dy) => {
    await p.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 6; i++)
      await p.cdp('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + (dx * i) / 6, y: y + (dy * i) / 6 }],
      });
    await p.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(400);
  };
  const tap = async sel => {
    const [x, y, w, a] = await f.boundingBox(sel);
    await swipe(x + w / 2, y + a / 2, 0, 0);
  };
  await js(`fillField('animation', 'none', 'change'); await wait(2000)`);
  r.retrato = await f.screenHash();
  r.detalheMaximo = await js(`return [$('columns').max, $('mouse-option').hidden]`);
  await tap('#open-mural');
  r.abriuMural = await js(`return $('mural-dialog').open`);
  await js(`chooseFiles('mural-input', [await createPhoto('b.png', '#f08aa8')]); await wait(1200)`);
  const [mx, my, mw, mh] = await f.boundingBox('#mural-preview');
  r.mural = await f.previewHash();
  await swipe(mx + mw * 0.3, my + mh * 0.3, 40, 30);
  r.arrastarComDedo = await f.previewHash();
  await tap('#edit-piece');
  r.editor = [await js(`return !$('mural-editor').hidden`), await f.screenHash()];
  await tap('[data-tab="color"]');
  await js(`fillField('mural-brightness', 35); await wait(500)`);
  r.abaAjustes = [await f.screenHash(), await f.previewHash()];
  await tap('#cancel-edit');
  r.cancelar = [await js(`return $('mural-editor').hidden`), await f.previewHash()];
  await tap('#mural-export');
  await wait(2500);
  r.gerado = [await js(`return [$('mural-dialog').open, $('total').textContent]`), await f.screenHash()];
  return r;
}

async function generatedFiles(p) {
  const js = await prepare(p),
    r = {};
  const blob = async name =>
    js(
      `const b = await __blobs['${name}']; return await new Promise(ok => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1]); l.readAsDataURL(b); })`,
    );
  await js(
    `fillField('animation', 'none', 'change'); await wait(800); $('save-png').click(); await waitFor(() => __downloads.includes('digitrait.png')); await wait(800)`,
  );
  r.png = await blob('digitrait.png');
  await js(
    `fillField('animation', 'swirl', 'change'); $('save-gif').click(); await waitFor(() => __downloads.includes('digitrait.gif'), 60000); await wait(800)`,
  );
  r.gif = await blob('digitrait.gif');
  await js(
    `chooseFiles('music-input', [createSound()]); await wait(1500); fillField('sound-style', $('sound-style').options[2].value); fillField('video-duration', 'clip', 'change'); await wait(400); $('save-video').click(); await waitFor(() => __downloads.includes('digitrait.mp4'), 60000); await wait(500)`,
  );
  r.mp4 = await blob('digitrait.mp4');
  return r;
}

// compara dois vídeos quadro a quadro, na própria página
const compareVideos = (a, b) => `
  const openVideo = async d => { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(await (await fetch('data:video/mp4;base64,' + d)).blob()); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; }); return v; };
  const [va, vb] = [await openVideo('${a}'), await openVideo('${b}')];
  const frameAt = async (v, t) => { await new Promise(ok => { v.onseeked = ok; v.currentTime = t; }); const c = new OffscreenCanvas(270, 340), x = c.getContext('2d'); x.drawImage(v, 0, 0, 270, 340); return x.getImageData(0, 0, 270, 340).data; };
  const measures = [];
  for (const t of [0.5, 2, 3.5, 5, 6.2]) { const p = await frameAt(va, t), q = await frameAt(vb, t); let s = 0, light = 0; for (let i = 0; i < p.length; i += 4) for (let c = 0; c < 3; c++) { s += Math.abs(p[i+c] - q[i+c]); light += p[i+c]; } measures.push([t, +(s / (270*340*3)).toFixed(3), Math.round(light / (270*340*3))]); }
  return { tamanho: [va.videoWidth, va.videoHeight, vb.videoWidth, vb.videoHeight], duracao: [va.duration, vb.duration], 'instante, diferença média (0-255), brilho': measures };`;

const scenario = { desktop: runDesktop, celular: runMobile, arquivos: generatedFiles }[mode];
const debugPort = { desktop: 9311, celular: 9321, arquivos: 9331 }[mode];
const ports = { desktop: [4184, 4185], celular: [4194, 4195], arquivos: [4204, 4205] }[mode];
const openServers = await serveBothVersions(...ports);
const res = {},
  pages = {};
let differenceCount = 0;
await Promise.all(
  [
    ['antes', ports[0]],
    ['novo', ports[1]],
  ].map(async ([name, port], i) => {
    const p = (pages[name] = await openPage(debugPort + i, `http://localhost:${port}/`));
    try {
      res[name] = { results: await scenario(p), errors: p.errors };
    } catch (e) {
      res[name] = { results: {}, failed: e.message.split('\n')[0], errors: p.errors };
    }
  }),
);
const a = res.antes,
  b = res.novo;
console.log(
  `== ${mode} == erros antes: ${JSON.stringify(a.errors)} ${a.failed ?? ''} | novo: ${JSON.stringify(b.errors)} ${b.failed ?? ''}`,
);
for (const k of new Set([...Object.keys(a.results), ...Object.keys(b.results)])) {
  const x = JSON.stringify(a.results[k]),
    y = JSON.stringify(b.results[k]);
  if (x !== y) differenceCount++;
  if (mode === 'arquivos')
    console.log(
      k,
      x === y ? 'IDÊNTICO byte a byte' : 'difere',
      Math.round((a.results[k]?.length ?? 0) * 0.75),
      Math.round((b.results[k]?.length ?? 0) * 0.75),
      'bytes',
    );
  else console.log(x === y ? 'igual ' : 'DIFERE', k, x === y ? (x.length < 90 ? x : '') : `antes=${x} novo=${y}`);
}
if (mode === 'arquivos' && a.results.mp4 && b.results.mp4 && a.results.mp4 !== b.results.mp4)
  console.log(JSON.stringify(await pages.novo.js(compareVideos(a.results.mp4, b.results.mp4))));
for (const p of Object.values(pages)) p.close();
await Promise.all(openServers.map(s => s.close())).catch(() => {});
process.exit(differenceCount || a.failed || b.failed || a.errors.length || b.errors.length ? 1 : 0);
