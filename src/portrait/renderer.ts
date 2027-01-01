// Desenha o retrato na placa de vídeo (WebGL 2): os números, um ponto para cada um.
import type { Particles, Frame } from '../core/types.ts';
import { drawCharacterStrip } from './characterStrip.ts';
import { createScreenPasses } from './screenPasses.ts';
import { FRAGMENT_SHADER, VERTEX_SHADER } from './shaders.ts';
import { link } from './webgl.ts';
import { CELL } from './particles.ts';
import { MOVEMENTS } from '../core/animations.ts';

// tamanho do retrato nos movimentos que o deformam, para as bordas não serem cortadas
export const WAVE_MARGIN = 0.95;

const NO_BARS = new Float32Array(16);
const NO_RINGS = [9, 9, 9, 9]; // anéis velhos demais para aparecer

export function createRenderer(canvas: HTMLCanvasElement | OffscreenCanvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false }) as WebGL2RenderingContext | null;
  if (!gl) return null;

  const program = link(gl, VERTEX_SHADER, FRAGMENT_SHADER); // desenha os números
  gl!.useProgram(program);

  const uniformNames = [
    'progress',
    'brightness',
    'usePhotoColor',
    'animation',
    'tint',
    'backgroundStrength',
    'hideNumbers',
    'time',
    'movement',
    'reveal',
    'pointSize',
    'portraitSize',
    'cameraCenter',
    'viewScale',
    'mouse',
    'mouseRadius',
    'soundLevels',
    'soundStyle',
    'bars',
    'ringAges',
    'presence',
    'soundIntensity',
    'circleSize',
    'isPixelMode',
    'overlap',
  ] as const;
  const uniforms = {} as Record<(typeof uniformNames)[number], WebGLUniformLocation | null>;
  for (const name of uniformNames) uniforms[name] = gl!.getUniformLocation(program, name);

  const { largeFrame, prepareLargeImage, downscaleToScreen, applyGrain } = createScreenPasses(gl, canvas);

  const characterStrip = gl!.createTexture()!;
  let digitInk: number | undefined;
  let compensation = 1;
  let current: { letters: string[]; byBrightness: boolean; base: number };
  const byBrightnessLocation = gl!.getUniformLocation(program, 'byBrightness');
  const stripCountLocation = gl!.getUniformLocation(program, 'stripCharCount');
  const portraitCountLocation = gl!.getUniformLocation(program, 'portraitCharCount');
  const particleArray = gl!.createVertexArray()!;

  gl!.blendFunc(gl!.SRC_ALPHA, gl!.ONE_MINUS_SRC_ALPHA);

  const buffers: Record<string, WebGLBuffer> = {};
  let particles: Particles | null = null;

  // Desenha cada caractere uma vez, lado a lado numa tira; a placa reaproveita
  // `base` é quantos são do retrato; o que vem depois é da mensagem escondida
  function setCharacters(letters: string[], byBrightness = false, outline = 3, base = letters.length) {
    current = { letters, byBrightness, base };
    const { image, ink } = drawCharacterStrip(letters, outline, base);

    // caracteres com menos tinta que os números ganham mais luz quando vistos de longe
    digitInk ??= ink; // a primeira tira desenhada é a dos números
    // no ASCII os caracteres vazios são as sombras: não há o que compensar
    if (outline === 3) compensation = byBrightness ? 1.35 : digitInk! / ink;

    gl!.bindTexture(gl!.TEXTURE_2D, characterStrip);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, image);
    gl!.generateMipmap(gl!.TEXTURE_2D);
    gl!.useProgram(program);
    gl!.uniform1f(stripCountLocation, letters.length);
    gl!.uniform1f(portraitCountLocation, base);
    gl!.uniform1f(byBrightnessLocation, byBrightness ? 1 : 0);
  }

  // Envia as partículas para a placa (uma vez por foto ou mudança de detalhe)
  function load(newParticles: Particles) {
    particles = newParticles;
    gl!.bindVertexArray(particleArray);
    for (const [name, [data, count]] of Object.entries(newParticles.attributes)) {
      buffers[name] ??= gl!.createBuffer();
      gl!.bindBuffer(gl!.ARRAY_BUFFER, buffers[name]);
      gl!.bufferData(gl!.ARRAY_BUFFER, data, gl!.STATIC_DRAW);
      const location = gl!.getAttribLocation(program, name);
      gl!.enableVertexAttribArray(location);
      gl!.vertexAttribPointer(location, count, gl!.FLOAT, false, 0, 0);
    }
  }

  // Desenha um quadro da animação
  // `isDirect` pula a redução: usado para salvar o PNG. Ele é desenhado em blocos:
  // `png` diz quantas vezes ampliar e qual bloco (canto superior esquerdo) cabe na tela
  function draw({
    progress,
    camera,
    brightness,
    grain = 0,
    usesPhotoColor,
    animation,
    tint,
    hasColoredBackground,
    hideNumbers = false,
    pixels = false,
    movement,
    revealMessage = 0,
    mouse,
    mouseRadius,
    mouseStrength,
    music,
    margin = false,
    isDirect = false,
    png = { scaleFactor: 1, x: 0, y: 0 },
    time = (performance.now() / 1000) % 3600,
  }: Frame) {
    const { width, height, total } = particles!;
    const columns = width / CELL;
    const effect = isDirect ? 0 : movement; // o PNG salvo fica parado
    const zoom = camera.zoom * (MOVEMENTS[effect].shrinks || margin ? WAVE_MARGIN : 1);
    // na imagem grande, cada número ocupa uma quantidade inteira de pixels
    const maximum = gl!.getParameter(gl!.MAX_TEXTURE_SIZE);
    // no modo Pixels o ponto é minúsculo: 2 bastam na tela, e no PNG vale 1 por pixel
    const cell = isDirect
      ? (pixels ? 1 : CELL) * png.scaleFactor
      : Math.min(
          Math.max(pixels ? 2 : 6, Math.ceil(canvas.width / columns)),
          Math.floor(maximum / Math.max(columns, height / CELL)),
        );
    const w = columns * cell;
    const h = (height / CELL) * cell;
    if (!isDirect) prepareLargeImage(w, h);

    gl!.bindFramebuffer(gl!.FRAMEBUFFER, isDirect ? null : largeFrame);
    // no PNG a área de desenho é a imagem inteira, deslocada para o bloco aparecer;
    // assim nenhum número é cortado na emenda entre dois blocos (no GL o y cresce para cima)
    if (isDirect) gl!.viewport(-png.x, png.y + canvas.height - h, w, h);
    else gl!.viewport(0, 0, w, h);
    gl!.useProgram(program);
    gl!.bindVertexArray(particleArray);
    gl!.enable(gl!.BLEND);
    gl!.clearColor(0, 0, 0, 1);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    gl!.uniform1f(uniforms.progress, progress);
    gl!.uniform1f(uniforms.brightness, brightness);
    gl!.uniform1f(uniforms.usePhotoColor, usesPhotoColor ? 1 : 0);
    gl!.uniform3fv(uniforms.tint, tint);
    gl!.uniform1i(uniforms.animation, animation);
    gl!.uniform1f(uniforms.backgroundStrength, hasColoredBackground ? 0.55 : 0);
    gl!.uniform1f(uniforms.hideNumbers, hideNumbers ? 1 : 0);
    gl!.uniform1f(uniforms.pointSize, cell * zoom);
    gl!.uniform1f(uniforms.isPixelMode, pixels ? 1 : 0);
    // quadrados cheios ganham sobra para não abrir frestas quando se mexem;
    // um pixel parado fica do tamanho exato, senão a imagem sairia deslocada
    const isStill =
      isDirect ||
      (!effect && !((music?.presence ?? 0) > 0) && progress >= 1 && !((mouse?.strength ?? 0) * mouseStrength > 0));
    gl!.uniform1f(uniforms.overlap, pixels && isStill ? 1 : 1.18);
    gl!.uniform1f(uniforms.time, time);
    gl!.uniform1i(uniforms.movement, effect);
    gl!.uniform1f(uniforms.reveal, isDirect ? 0 : revealMessage); // o PNG nunca entrega a mensagem
    gl!.uniform2f(uniforms.portraitSize, width, height);
    gl!.uniform2f(uniforms.cameraCenter, camera.x, camera.y);
    gl!.uniform2f(uniforms.viewScale, (2 * zoom) / width, (-2 * zoom) / height);
    gl!.uniform3f(
      uniforms.mouse,
      mouse?.x ?? 0,
      mouse?.y ?? 0,
      mouse && !isDirect ? mouse.strength * mouseStrength : 0,
    );
    gl!.uniform1f(uniforms.mouseRadius, (mouseRadius * width) / camera.zoom); // mesmo tamanho na tela, com ou sem zoom
    // sem música (null), tudo zerado e o estilo Pulso, que parado não faz nada
    gl!.uniform1i(uniforms.soundStyle, music?.style ?? 0);
    gl!.uniform3fv(uniforms.soundLevels, music?.levels ?? [0, 0, 0]);
    gl!.uniform1fv(uniforms.bars, music?.bars ?? NO_BARS);
    gl!.uniform1fv(uniforms.ringAges, music?.rings ?? NO_RINGS);
    gl!.uniform1f(uniforms.presence, music?.presence ?? 0);
    gl!.uniform1f(uniforms.soundIntensity, music?.intensity ?? 0);
    gl!.uniform1f(uniforms.circleSize, music?.circle ?? 1);
    gl!.drawArrays(gl!.POINTS, 0, total);
    if (!isDirect) downscaleToScreen(w, cell * zoom, hasColoredBackground, pixels, compensation);
    // o grão acompanha o tamanho da imagem inteira, para a tela e os arquivos parecerem iguais
    if (grain > 0)
      applyGrain(
        grain,
        isDirect ? Math.max(w, h) : Math.max(canvas.width, canvas.height),
        isDirect ? png : { x: 0, y: 0 },
      );
  }

  setCharacters(Array.from('0123456789'));

  // muda só a espessura do traço, mantendo os mesmos caracteres
  const thicken = (outline: number) => setCharacters(current.letters, current.byBrightness, outline, current.base);

  return { load, setCharacters, thicken, draw };
}
