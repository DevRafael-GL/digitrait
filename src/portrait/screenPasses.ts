// As passadas depois dos números: reduzir a imagem grande para a tela e aplicar o granulado.
import type { Point } from '../core/types.ts';
import { GRAIN_SHADER, SCREEN_FRAGMENT_SHADER, SCREEN_VERTEX_SHADER } from './shaders.ts';
import { link } from './webgl.ts';

export function createScreenPasses(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement | OffscreenCanvas) {
  const downscaleProgram = link(gl, SCREEN_VERTEX_SHADER, SCREEN_FRAGMENT_SHADER); // reduz para a tela
  gl.useProgram(downscaleProgram);
  gl.uniform1i(gl.getUniformLocation(downscaleProgram, 'image'), 1); // usa a textura 1
  const downscaleArea = gl.getUniformLocation(downscaleProgram, 'sampleArea');
  const downscaleGain = gl.getUniformLocation(downscaleProgram, 'gain');

  const grainProgram = link(gl, SCREEN_VERTEX_SHADER, GRAIN_SHADER); // granulado por cima de tudo
  const grainNames = ['tileCorner', 'canvasHeight', 'grainSize', 'strength'] as const;
  const grainLocations = {} as Record<(typeof grainNames)[number], WebGLUniformLocation | null>;
  for (const name of grainNames) grainLocations[name] = gl.getUniformLocation(grainProgram, name);

  const emptyArray = gl.createVertexArray()!;

  // imagem grande, fora da tela, onde os números são desenhados primeiro
  const largeImage = gl.createTexture()!;
  const largeFrame = gl.createFramebuffer()!;
  const large = { width: 0, height: 0 };

  function prepareLargeImage(width: number, height: number) {
    if (large.width === width && large.height === height) return;
    Object.assign(large, { width, height });
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, largeImage);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, largeFrame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, largeImage, 0);
    gl.activeTexture(gl.TEXTURE0);
  }

  // Soma o ruído à imagem pronta: uma passada clareia, a outra escurece
  function applyGrain(amount: number, longestSide: number, corner: Point) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(grainProgram);
    gl.bindVertexArray(emptyArray);
    gl.uniform2f(grainLocations.tileCorner, corner.x, corner.y);
    gl.uniform1f(grainLocations.canvasHeight, canvas.height);
    gl.uniform1f(grainLocations.grainSize, Math.max(longestSide / 900, 1));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (const [equation, sign] of [
      [gl.FUNC_ADD, 1],
      [gl.FUNC_REVERSE_SUBTRACT, -1],
    ]) {
      gl.blendEquation(equation);
      gl.uniform1f(grainLocations.strength, sign * amount * 0.22);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // volta à mistura usada pelos números
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  function downscaleToScreen(
    largeWidth: number,
    imageNumber: number,
    hasColoredBackground?: boolean,
    pixels?: boolean,
    compensation = 1,
  ) {
    const ratio = largeWidth / canvas.width;
    // Se o número fica com menos de 4 pixels na tela, tira-se a média de um número
    // inteiro: não dá para lê-lo mesmo, e assim a grade não gera manchas.
    const side = !pixels && imageNumber / ratio < 4 ? imageNumber : ratio;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(downscaleProgram);
    gl.bindVertexArray(emptyArray);
    gl.disable(gl.BLEND);
    // Sem fundo, números minúsculos viram uma média com o preto: clareamos essa
    // média. Quando já dá para ler (perto de 10 pixels), a compensação some.
    const isReadable = Math.min(Math.max((imageNumber / ratio - 3) / 7, 0), 1);
    gl.uniform1f(downscaleGain, hasColoredBackground ? 1 : 1.7 * compensation * (1 - isReadable) + isReadable);
    gl.uniform2f(downscaleArea, side / large.width, side / large.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return { largeFrame, prepareLargeImage, downscaleToScreen, applyGrain };
}
