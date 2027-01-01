// Usa botões, música e janelas do site publicado, do novo e do servidor de desenvolvimento, e compara.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PROJECT_ROOT, serveBothVersions, wait, openPage, PAGE_HELPERS } from './browser.mjs';

const vite = await import(pathToFileURL(path.join(PROJECT_ROOT, 'node_modules/vite/dist/node/index.js')).href);
const servers = await serveBothVersions(4174, 4175);
const dev = await vite.createServer({
  root: PROJECT_ROOT,
  server: { port: 5174, strictPort: true },
  logLevel: 'error',
});
await dev.listen();

async function walkthrough(p, isFull) {
  const steps = {},
    js = c => p.js(PAGE_HELPERS + c);
  const mouse = (type, x, y, extra = {}) =>
    p.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
  steps.inicio = await js('return readControls()');
  steps.foto = await js(
    `chooseFiles('photo-input', [await createPhoto('a.png', '#c89878')]); await waitFor(() => !$('open-download').disabled, 8000); return !$('open-download').disabled`,
  );
  steps.musica = await js(
    `chooseFiles('music-input', [createSound()]); await wait(1500); fillField('sound-style', $('sound-style').options[2].value); fillField('circle-size', 60); fillField('clip-start', 1); await wait(300); return [!$('circle-control').hidden, $('circle-size-value').textContent, $('clip-start-value').textContent, $('music-name').textContent]`,
  );
  steps.temas = await js(
    `const b = [...$('presets').children]; b[1].click(); await wait(400); const m = b.map(x => x.getAttribute('aria-pressed')); b[0].click(); await wait(300); return m`,
  );
  steps.pixels = await js(
    `const o = [...$('charset').options].find(o => /pixel/i.test(o.text)); fillField('charset', o.value, 'change'); await wait(500); const r = [$('message').disabled, $('columns').parentElement.hidden, $('background-option').hidden]; fillField('charset', $('charset').options[0].value, 'change'); await wait(300); return r`,
  );
  steps.mensagem = await js(
    `fillField('message', 'oi'); await wait(400); $('reveal').click(); await wait(400); const r = [$('pick-spot').disabled, $('reveal').disabled]; $('reveal').click(); return r`,
  );
  const r = await js(
    `$('framing').open = true; await wait(1500); const b = $('canvas').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]`,
  );
  await mouse('mouseWheel', r[0], r[1], { deltaX: 0, deltaY: -300 });
  await wait(300);
  await mouse('mousePressed', r[0], r[1]);
  await mouse('mouseMoved', r[0] + 60, r[1] + 30, { buttons: 1 });
  await mouse('mouseReleased', r[0] + 60, r[1] + 30);
  await wait(600);
  steps.enquadrar = await js(
    `const v = ['framing-zoom','framing-x','framing-y'].map(i => $(i).value); $('center-photo').click(); $('framing').open = false; return v`,
  );
  steps.texto = await js(
    `$('copy-text').click(); await waitFor(() => window.__copied, 8000); return window.__copied > 100`,
  );
  steps.png = await js(
    `const countDisabled = () => all('.panel :is(input,button,select,textarea):disabled').length, a = countDisabled(); $('save-png').click(); await waitFor(() => __downloads.includes('digitrait.png')); await wait(800); return [__downloads.at(-1), a, countDisabled()]`,
  );
  if (!isFull) {
    steps.video = await js(
      `$('save-video').click(); await waitFor(() => __downloads.includes('digitrait.mp4'), 50000); await wait(300); return [__downloads.includes('digitrait.mp4'), $('notice').textContent]`,
    );
    return steps;
  }
  steps.gif = await js(
    `$('save-gif').click(); await waitFor(() => __downloads.includes('digitrait.gif')); await wait(800); return [__downloads.at(-1), $('save-gif').disabled]`,
  );
  steps.video = await js(
    `$('save-video').click(); await waitFor(() => __downloads.includes('digitrait.mp4'), 60000); await wait(300); return [__downloads.includes('digitrait.mp4'), $('notice').textContent]`,
  );
  steps.mural =
    await js(`$('open-mural').click(); await wait(800); chooseFiles('mural-input', [await createPhoto('b.png', '#6fc2b5'), await createPhoto('c.png', '#f08aa8')]); await wait(1500);
    $('mural-grid').click(); await wait(300); $('edit-piece').click(); await wait(400); fillField('mural-brightness', 30); fillField('mural-border', 50); fillField('mural-corners', 40); one('[data-rotate]').click(); await wait(500);
    const r = [$('mural-brightness-value').textContent, $('mural-border-value').textContent, $('mural-size').value, $('mural-list').children.length]; $('finish-edit').click(); $('mural-export').click(); await wait(2500); return [...r, $('mural-dialog').open]`);
  steps.tela = await js(
    `$('fullscreen-button').click(); await wait(500); const a = classNames(document.body); dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await wait(500); return [a, classNames(document.body)]`,
  );
  steps.baixar = await js(
    `$('open-download').click(); await wait(200); const a = $('download-dialog').open; $('close-download').click(); return [a, $('download-dialog').open]`,
  );
  steps.fim = await js('await wait(800); return readControls()');
  return steps;
}

async function screenRecording(p) {
  const js = c => p.js(PAGE_HELPERS + c);
  return js(
    `chooseFiles('photo-input', [await createPhoto('a.png', '#c89878')]); await wait(1500); fillField('message', 'oi'); await wait(300); $('save-video').click(); await waitFor(() => __downloads.length, 40000); await wait(800); return [__downloads[0], $('notice').textContent, $('save-video').disabled, $('save-gif').disabled]`,
  );
}

const cases = [
  ['antes', 9301, 'http://localhost:4174/', false, p => walkthrough(p, true)],
  ['novo', 9302, 'http://localhost:4175/', false, p => walkthrough(p, true)],
  ['dev', 9303, 'http://localhost:5174/', false, p => walkthrough(p, false)],
  ['gravacao-antes', 9304, 'http://localhost:4174/', true, screenRecording],
  ['gravacao-novo', 9305, 'http://localhost:4175/', true, screenRecording],
];
const res = {};
await Promise.all(
  cases.map(async ([name, port, url, noEncoder, f]) => {
    let p;
    try {
      p = await openPage(port, url, noEncoder);
      res[name] = { steps: await f(p), errors: p.errors };
    } catch (e) {
      res[name] = { failed: e.message.split('\n')[0], errors: p?.errors };
    } finally {
      p?.close();
    }
  }),
);
for (const [name, r] of Object.entries(res)) {
  console.log('##', name, r.failed ? 'FALHOU: ' + r.failed : '', 'erros:', JSON.stringify(r.errors));
  for (const [k, v] of Object.entries(r.steps ?? {}))
    if (!['inicio', 'fim'].includes(k)) console.log('  ', k, JSON.stringify(v));
}
for (const k of ['inicio', 'fim']) {
  const a = res.antes?.steps?.[k] ?? [],
    b = res.novo?.steps?.[k] ?? [];
  const differences = [
    ...a.filter(x => !b.includes(x)).map(x => '- ' + x),
    ...b.filter(x => !a.includes(x)).map(x => '+ ' + x),
  ];
  console.log(
    `estado ${k}: ${a.length} controles, diferenças:`,
    differences.length ? '\n' + differences.join('\n') : 'nenhuma',
  );
}

const failed = Object.values(res).some(r => r.failed || r.errors?.length);
const hasChanged = ['inicio', 'fim'].some(
  k => JSON.stringify(res.antes?.steps?.[k]) !== JSON.stringify(res.novo?.steps?.[k]),
);
const haveStepsChanged = JSON.stringify(res.antes?.steps) !== JSON.stringify(res.novo?.steps);
await Promise.all([...servers, dev].map(s => s.close())).catch(() => {});
process.exit(failed || hasChanged || haveStepsChanged ? 1 : 0);
