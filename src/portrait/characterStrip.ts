// Desenha os caracteres lado a lado numa tira, que a placa de vídeo reaproveita em cada ponto.

// Quanto da tira é tinta, contando a opacidade como o shader conta
function measureInk(ctx: CanvasRenderingContext2D, { width, height }: { width: number; height: number }) {
  const { data } = ctx.getImageData(0, 0, width, height);
  let sum = 0;
  for (let i = 3; i < data.length; i += 4) sum += Math.min(data[i] * 2, 255);
  return sum / (width * height * 255);
}

// Devolve a tira e quanto dela é tinta, contando só os `base` caracteres do retrato
export function drawCharacterStrip(letters: string[], outline: number, base: number) {
  // no worker do vídeo não há página (document)
  const strip = typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  strip.width = 64 * letters.length;
  strip.height = 64;
  const ctx = strip.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  // largos e grossos, quase encostando nos vizinhos, para sobrar pouco preto
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = outline;
  letters.forEach((letter, i) => {
    // o resto é um pouco menor, para as "pernas" do g e os acentos caberem
    ctx.font = `bold ${/[0-9A-Z]/.test(letter) ? 78 : 64}px monospace`;
    ctx.save();
    ctx.translate(i * 64 + 32, 35);
    ctx.scale(Math.min(1.3, 60 / ctx.measureText(letter).width), 1); // M e W não invadem o vizinho
    ctx.fillText(letter, 0, 0);
    ctx.strokeText(letter, 0, 0);
    ctx.restore();
  });
  return { image: strip, ink: measureInk(ctx, { width: 64 * base, height: 64 }) };
}
