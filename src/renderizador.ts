// Tudo o que fala com a placa de vídeo (WebGL 2) fica aqui.
import type { Particulas, Ponto, Quadro } from './tipos.ts';
import { SHADER_VERTICE, SHADER_PIXEL, SHADER_TELA_VERTICE, SHADER_TELA_PIXEL, SHADER_GRAO } from './shaders.ts';
import { CELULA } from './particulas.ts';
import { MOVIMENTOS } from './animacoes.ts';

// tamanho do retrato nos movimentos que o deformam, para as bordas não serem cortadas
export const MARGEM_DA_ONDA = 0.95;

const SEM_BARRAS = new Float32Array(16);
const SEM_ANEIS = [9, 9, 9, 9]; // anéis velhos demais para aparecer

export function criarRenderizador(tela: HTMLCanvasElement | OffscreenCanvas) {
  const gl = tela.getContext('webgl2', { alpha: false, antialias: false }) as WebGL2RenderingContext | null;
  if (!gl) return null;

  const programa = ligar(SHADER_VERTICE, SHADER_PIXEL); // desenha os números
  const reducao = ligar(SHADER_TELA_VERTICE, SHADER_TELA_PIXEL); // reduz para a tela
  gl!.useProgram(programa);

  const uniforme = {} as Record<string, WebGLUniformLocation | null>;
  for (const nome of [
    'progresso',
    'brilho',
    'usarCor',
    'animacao',
    'tom',
    'fundo',
    'semNumeros',
    'tempo',
    'movimento',
    'revelar',
    'tamanhoPonto',
    'tamanho',
    'centro',
    'escala',
    'mouse',
    'raioMouse',
    'som',
    'estiloSom',
    'barras',
    'aneis',
    'presenca',
    'forcaSom',
    'circulo',
    'pixel',
    'folga',
  ]) {
    uniforme[nome] = gl!.getUniformLocation(programa, nome);
  }

  gl!.useProgram(reducao);
  gl!.uniform1i(gl!.getUniformLocation(reducao, 'imagem'), 1); // usa a textura 1
  const areaDaReducao = gl!.getUniformLocation(reducao, 'area');
  const ganhoDaReducao = gl!.getUniformLocation(reducao, 'ganho');

  const grao = ligar(SHADER_TELA_VERTICE, SHADER_GRAO); // granulado por cima de tudo
  const graoEm = {} as Record<string, WebGLUniformLocation | null>;
  for (const nome of ['canto', 'altura', 'celula', 'forca']) graoEm[nome] = gl!.getUniformLocation(grao, nome);

  const tiraDeCaracteres = gl!.createTexture()!;
  let tintaDosNumeros: number | undefined;
  let compensacao = 1;
  let atuais: { letras: string[]; porBrilho: boolean; base: number };
  const avisoDeBrilho = gl!.getUniformLocation(programa, 'porBrilho');
  const quantosNaTira = gl!.getUniformLocation(programa, 'quantos');
  const quantosDoRetrato = gl!.getUniformLocation(programa, 'quantosBase');
  const listaDeNumeros = gl!.createVertexArray()!;
  const listaVazia = gl!.createVertexArray()!;

  // imagem grande, fora da tela, onde os números são desenhados primeiro
  const imagemGrande = gl!.createTexture()!;
  const quadroGrande = gl!.createFramebuffer()!;
  const grande = { largura: 0, altura: 0 };

  gl!.blendFunc(gl!.SRC_ALPHA, gl!.ONE_MINUS_SRC_ALPHA);

  const buffers: Record<string, WebGLBuffer> = {};
  let particulas: Particulas | null = null;

  function ligar(vertice: string, pixel: string) {
    const novo = gl!.createProgram()!;
    gl!.attachShader(novo, compilar(gl!.VERTEX_SHADER, vertice));
    gl!.attachShader(novo, compilar(gl!.FRAGMENT_SHADER, pixel));
    gl!.linkProgram(novo);
    if (!gl!.getProgramParameter(novo, gl!.LINK_STATUS)) throw new Error(gl!.getProgramInfoLog(novo)!);
    return novo;
  }

  function prepararImagemGrande(largura: number, altura: number) {
    if (grande.largura === largura && grande.altura === altura) return;
    Object.assign(grande, { largura, altura });
    gl!.activeTexture(gl!.TEXTURE1);
    gl!.bindTexture(gl!.TEXTURE_2D, imagemGrande);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, largura, altura, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, quadroGrande);
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, imagemGrande, 0);
    gl!.activeTexture(gl!.TEXTURE0);
  }

  function compilar(tipo: number, codigo: string) {
    const shader = gl!.createShader(tipo)!;
    gl!.shaderSource(shader, codigo);
    gl!.compileShader(shader);
    if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(shader)!);
    return shader;
  }

  // Quanto da tira é tinta, contando a opacidade como o shader conta
  function medirTinta(ctx: CanvasRenderingContext2D, { width, height }: { width: number; height: number }) {
    const { data } = ctx.getImageData(0, 0, width, height);
    let soma = 0;
    for (let i = 3; i < data.length; i += 4) soma += Math.min(data[i] * 2, 255);
    return soma / (width * height * 255);
  }

  // Desenha cada caractere uma vez, lado a lado numa tira; a placa reaproveita
  // `base` é quantos são do retrato; o que vem depois é da mensagem escondida
  function definirCaracteres(letras: string[], porBrilho = false, contorno = 3, base = letras.length) {
    atuais = { letras, porBrilho, base };
    // no worker do vídeo não há página (document)
    const tira = typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
    tira.width = 64 * letras.length;
    tira.height = 64;
    const ctx = tira.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    // largos e grossos, quase encostando nos vizinhos, para sobrar pouco preto
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = contorno;
    letras.forEach((letra, i) => {
      // o resto é um pouco menor, para as "pernas" do g e os acentos caberem
      ctx.font = `bold ${/[0-9A-Z]/.test(letra) ? 78 : 64}px monospace`;
      ctx.save();
      ctx.translate(i * 64 + 32, 35);
      ctx.scale(Math.min(1.3, 60 / ctx.measureText(letra).width), 1); // M e W não invadem o vizinho
      ctx.fillText(letra, 0, 0);
      ctx.strokeText(letra, 0, 0);
      ctx.restore();
    });

    // caracteres com menos tinta que os números ganham mais luz quando vistos de longe
    const tinta = medirTinta(ctx, { width: 64 * base, height: 64 });
    tintaDosNumeros ??= tinta; // a primeira tira desenhada é a dos números
    // no ASCII os caracteres vazios são as sombras: não há o que compensar
    if (contorno === 3) compensacao = porBrilho ? 1.35 : tintaDosNumeros! / tinta;

    gl!.bindTexture(gl!.TEXTURE_2D, tiraDeCaracteres);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, tira);
    gl!.generateMipmap(gl!.TEXTURE_2D);
    gl!.useProgram(programa);
    gl!.uniform1f(quantosNaTira, letras.length);
    gl!.uniform1f(quantosDoRetrato, base);
    gl!.uniform1f(avisoDeBrilho, porBrilho ? 1 : 0);
  }

  // Envia as partículas para a placa (uma vez por foto ou mudança de detalhe)
  function carregar(novas: Particulas) {
    particulas = novas;
    gl!.bindVertexArray(listaDeNumeros);
    for (const [nome, [dados, quantos]] of Object.entries(novas.atributos)) {
      buffers[nome] ??= gl!.createBuffer();
      gl!.bindBuffer(gl!.ARRAY_BUFFER, buffers[nome]);
      gl!.bufferData(gl!.ARRAY_BUFFER, dados, gl!.STATIC_DRAW);
      const local = gl!.getAttribLocation(programa, nome);
      gl!.enableVertexAttribArray(local);
      gl!.vertexAttribPointer(local, quantos, gl!.FLOAT, false, 0, 0);
    }
  }

  // Desenha um quadro da animação
  // `direto` pula a redução: usado para salvar o PNG. Ele é desenhado em blocos:
  // `png` diz quantas vezes ampliar e qual bloco (canto superior esquerdo) cabe na tela
  function desenhar({
    progresso,
    camera,
    brilho,
    granulado = 0,
    usarCor,
    animacao,
    tom,
    fundoColorido,
    semNumeros = false,
    pixels = false,
    movimento,
    revelar = 0,
    mouse,
    alcanceMouse,
    forcaMouse,
    musica,
    margem = false,
    direto = false,
    png = { ampliar: 1, x: 0, y: 0 },
    tempo = (performance.now() / 1000) % 3600,
  }: Quadro) {
    const { largura, altura, total } = particulas!;
    const colunas = largura / CELULA;
    const efeito = direto ? 0 : movimento; // o PNG salvo fica parado
    const zoom = camera.zoom * (MOVIMENTOS[efeito].encolhe || margem ? MARGEM_DA_ONDA : 1);
    // na imagem grande, cada número ocupa uma quantidade inteira de pixels
    const maximo = gl!.getParameter(gl!.MAX_TEXTURE_SIZE);
    // no modo Pixels o ponto é minúsculo: 2 bastam na tela, e no PNG vale 1 por pixel
    const celula = direto
      ? (pixels ? 1 : CELULA) * png.ampliar
      : Math.min(
          Math.max(pixels ? 2 : 6, Math.ceil(tela.width / colunas)),
          Math.floor(maximo / Math.max(colunas, altura / CELULA)),
        );
    const w = colunas * celula;
    const h = (altura / CELULA) * celula;
    if (!direto) prepararImagemGrande(w, h);

    gl!.bindFramebuffer(gl!.FRAMEBUFFER, direto ? null : quadroGrande);
    // no PNG a área de desenho é a imagem inteira, deslocada para o bloco aparecer;
    // assim nenhum número é cortado na emenda entre dois blocos (no GL o y cresce para cima)
    if (direto) gl!.viewport(-png.x, png.y + tela.height - h, w, h);
    else gl!.viewport(0, 0, w, h);
    gl!.useProgram(programa);
    gl!.bindVertexArray(listaDeNumeros);
    gl!.enable(gl!.BLEND);
    gl!.clearColor(0, 0, 0, 1);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    gl!.uniform1f(uniforme.progresso, progresso);
    gl!.uniform1f(uniforme.brilho, brilho);
    gl!.uniform1f(uniforme.usarCor, usarCor ? 1 : 0);
    gl!.uniform3fv(uniforme.tom, tom);
    gl!.uniform1i(uniforme.animacao, animacao);
    gl!.uniform1f(uniforme.fundo, fundoColorido ? 0.55 : 0);
    gl!.uniform1f(uniforme.semNumeros, semNumeros ? 1 : 0);
    gl!.uniform1f(uniforme.tamanhoPonto, celula * zoom);
    gl!.uniform1f(uniforme.pixel, pixels ? 1 : 0);
    // quadrados cheios ganham sobra para não abrir frestas quando se mexem;
    // um pixel parado fica do tamanho exato, senão a imagem sairia deslocada
    const parado =
      direto ||
      (!efeito && !((musica?.presenca ?? 0) > 0) && progresso >= 1 && !((mouse?.forca ?? 0) * forcaMouse > 0));
    gl!.uniform1f(uniforme.folga, pixels && parado ? 1 : 1.18);
    gl!.uniform1f(uniforme.tempo, tempo);
    gl!.uniform1i(uniforme.movimento, efeito);
    gl!.uniform1f(uniforme.revelar, direto ? 0 : revelar); // o PNG nunca entrega a mensagem
    gl!.uniform2f(uniforme.tamanho, largura, altura);
    gl!.uniform2f(uniforme.centro, camera.x, camera.y);
    gl!.uniform2f(uniforme.escala, (2 * zoom) / largura, (-2 * zoom) / altura);
    gl!.uniform3f(uniforme.mouse, mouse?.x ?? 0, mouse?.y ?? 0, mouse && !direto ? mouse.forca * forcaMouse : 0);
    gl!.uniform1f(uniforme.raioMouse, (alcanceMouse * largura) / camera.zoom); // mesmo tamanho na tela, com ou sem zoom
    // sem música (null), tudo zerado e o estilo Pulso, que parado não faz nada
    gl!.uniform1i(uniforme.estiloSom, musica?.estilo ?? 0);
    gl!.uniform3fv(uniforme.som, musica?.niveis ?? [0, 0, 0]);
    gl!.uniform1fv(uniforme.barras, musica?.barras ?? SEM_BARRAS);
    gl!.uniform1fv(uniforme.aneis, musica?.aneis ?? SEM_ANEIS);
    gl!.uniform1f(uniforme.presenca, musica?.presenca ?? 0);
    gl!.uniform1f(uniforme.forcaSom, musica?.intensidade ?? 0);
    gl!.uniform1f(uniforme.circulo, musica?.circulo ?? 1);
    gl!.drawArrays(gl!.POINTS, 0, total);
    if (!direto) reduzirParaTela(w, celula * zoom, fundoColorido, pixels);
    // o grão acompanha o tamanho da imagem inteira, para a tela e os arquivos parecerem iguais
    if (granulado > 0)
      granular(granulado, direto ? Math.max(w, h) : Math.max(tela.width, tela.height), direto ? png : { x: 0, y: 0 });
  }

  // Soma o ruído à imagem pronta: uma passada clareia, a outra escurece
  function granular(quanto: number, maiorLado: number, canto: Ponto) {
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    gl!.viewport(0, 0, tela.width, tela.height);
    gl!.useProgram(grao);
    gl!.bindVertexArray(listaVazia);
    gl!.uniform2f(graoEm.canto, canto.x, canto.y);
    gl!.uniform1f(graoEm.altura, tela.height);
    gl!.uniform1f(graoEm.celula, Math.max(maiorLado / 900, 1));
    gl!.enable(gl!.BLEND);
    gl!.blendFunc(gl!.ONE, gl!.ONE);
    for (const [equacao, sinal] of [
      [gl!.FUNC_ADD, 1],
      [gl!.FUNC_REVERSE_SUBTRACT, -1],
    ]) {
      gl!.blendEquation(equacao);
      gl!.uniform1f(graoEm.forca, sinal * quanto * 0.22);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    }
    // volta à mistura usada pelos números
    gl!.blendEquation(gl!.FUNC_ADD);
    gl!.blendFunc(gl!.SRC_ALPHA, gl!.ONE_MINUS_SRC_ALPHA);
  }

  function reduzirParaTela(larguraGrande: number, numeroNaImagem: number, fundoColorido?: boolean, pixels?: boolean) {
    const razao = larguraGrande / tela.width;
    // Se o número fica com menos de 4 pixels na tela, tira-se a média de um número
    // inteiro: não dá para lê-lo mesmo, e assim a grade não gera manchas.
    const lado = !pixels && numeroNaImagem / razao < 4 ? numeroNaImagem : razao;

    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    gl!.viewport(0, 0, tela.width, tela.height);
    gl!.useProgram(reducao);
    gl!.bindVertexArray(listaVazia);
    gl!.disable(gl!.BLEND);
    // Sem fundo, números minúsculos viram uma média com o preto: clareamos essa
    // média. Quando já dá para ler (perto de 10 pixels), a compensação some.
    const legivel = Math.min(Math.max((numeroNaImagem / razao - 3) / 7, 0), 1);
    gl!.uniform1f(ganhoDaReducao, fundoColorido ? 1 : 1.7 * compensacao * (1 - legivel) + legivel);
    gl!.uniform2f(areaDaReducao, lado / grande.largura, lado / grande.altura);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }

  definirCaracteres(Array.from('0123456789'));

  // muda só a espessura do traço, mantendo os mesmos caracteres
  const engrossar = (contorno: number) => definirCaracteres(atuais.letras, atuais.porBrilho, contorno, atuais.base);

  return { carregar, definirCaracteres, engrossar, desenhar };
}
