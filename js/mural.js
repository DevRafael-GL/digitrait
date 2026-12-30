// Mural: várias fotos arrastadas, redimensionadas e sobrepostas. No fim viram uma imagem só,
// que segue o mesmo caminho de uma foto comum: o resto do programa nem fica sabendo.
// Usa o que o app.js define: foto, usarFoto, $, telaDeToque.

const janelaMural = $('janela-mural');
const previa = $('previa-mural');
const pecas = [];            // a ordem da lista é a ordem de sobreposição
let escolhida = null;        // a peça selecionada
let gesto = null;          // o que está sendo feito com o ponteiro
let proporcaoOriginal = 4 / 5;
let guias = [];              // linhas de alinhamento mostradas enquanto se arrasta
let antesDaGrade = null;     // como as peças estavam, para desfazer a grade
let ajustandoFoto = false;   // arrastar move a foto dentro do quadro dela, e não o quadro
let fotoVista = null;        // a última foto que o mural já conhece

const MAXIMO_DE_PECAS = 20;
const LADO_DA_PECA = telaDeToque ? 1200 : 2000;   // fotos grandes são reduzidas ao entrar
const LADO_DO_MURAL = telaDeToque ? 1080 : 1920;  // maior lado da imagem gerada
const LADO_DA_PREVIA = 1000;
const IMA = 8;               // a quantos pixels da tela uma borda "gruda" numa linha
// onde cada foto nova aparece, para não caírem todas uma em cima da outra
const LUGARES = [[0.3, 0.3], [0.7, 0.7], [0.7, 0.3], [0.3, 0.7], [0.5, 0.5]];

const avisoDoMural = texto => { $('aviso-mural').textContent = texto; };
const prenderNoMural = (valor, minimo, maximo) => Math.min(Math.max(valor, minimo), maximo);

function proporcaoDoMural() {
  const valor = $('formato-mural').value;
  return valor === 'original' ? proporcaoOriginal : Number(valor);
}

function medidas(maiorLado) {
  const proporcao = proporcaoDoMural(); // largura / altura
  return proporcao > 1 ? [maiorLado, Math.round(maiorLado / proporcao)] : [Math.round(maiorLado * proporcao), maiorLado];
}

// largura / altura do que aparece: a da foto, ou a do recorte feito pela grade
const proporcaoDaPeca = ({ imagem, corte }) => corte ?? imagem.width / imagem.height;

// x e y são o centro, em fração do mural; `largura` é fração da largura dele.
// A altura vem da proporção da própria foto: trocar o formato não distorce ninguém.
function caixa(peca, l, a) {
  const { x, y, largura } = peca;
  const w = largura * l;
  const h = w / proporcaoDaPeca(peca);
  return { x: x * l - w / 2, y: y * a - h / 2, w, h };
}

// Onde a foto fica dentro do quadro recortado. Com zoom 1 ela o enche; `focoX` e `focoY`
// (de 0 a 1) dizem qual parte aparece. Sem ajuste, o meio, puxado para o rosto.
function fotoNoQuadro({ imagem, zoom = 1, focoX = 0.5, focoY = 0.35 }, largura, altura) {
  const escala = Math.max(largura / imagem.width, altura / imagem.height) * zoom;
  const w = imagem.width * escala, h = imagem.height * escala;
  return { x: (largura - w) * focoX, y: (altura - h) * focoY, w, h };
}

// o zoom em que a foto aparece inteira dentro do quadro
function zoomDaFotoInteira(peca) {
  const razao = proporcaoDaPeca(peca) * peca.imagem.height / peca.imagem.width;
  return Math.min(razao, 1 / razao);
}

// a mesma função desenha a prévia e a imagem final
function pintarMural(ctx, l, a) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, l, a);
  ctx.imageSmoothingQuality = 'high';
  for (const peca of pecas) {
    const { x, y, w, h } = caixa(peca, l, a);
    // bordas em pixels inteiros: peças encostadas não deixam um risco entre elas
    const esquerda = Math.round(x), topo = Math.round(y);
    const largura = Math.round(x + w) - esquerda, altura = Math.round(y + h) - topo;
    if (!peca.corte) {
      ctx.drawImage(peca.imagem, esquerda, topo, largura, altura);
      continue;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(esquerda, topo, largura, altura);
    ctx.clip();
    ctx.fillRect(esquerda, topo, largura, altura); // preto onde a foto afastada não alcança
    const dentro = fotoNoQuadro(peca, largura, altura);
    ctx.drawImage(peca.imagem, esquerda + dentro.x, topo + dentro.y, dentro.w, dentro.h);
    ctx.restore();
  }
}

// quantos pixels da prévia cabem em um pixel da tela
const escalaDaPrevia = () => previa.width / (previa.getBoundingClientRect().width || previa.width);

function desenharPrevia() {
  [previa.width, previa.height] = medidas(LADO_DA_PREVIA);
  const ctx = previa.getContext('2d');
  pintarMural(ctx, previa.width, previa.height);
  if (!pecas.length) { // vazio, o quadro diz por onde começar
    ctx.fillStyle = '#948c92';
    ctx.font = `${16 * escalaDaPrevia()}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ['Toque em + Fotos', 'para começar'].forEach((linha, i) =>
      ctx.fillText(linha, previa.width / 2, previa.height / 2 + (i - 0.5) * 24 * escalaDaPrevia()));
  }
  const e = escalaDaPrevia();
  ctx.strokeStyle = '#ff4fa3';
  ctx.lineWidth = e;
  for (const { eixo, em } of guias) {
    ctx.beginPath();
    if (eixo === 'x') { ctx.moveTo(em, 0); ctx.lineTo(em, previa.height); }
    else { ctx.moveTo(0, em); ctx.lineTo(previa.width, em); }
    ctx.stroke();
  }
  if (!escolhida) return;
  const { x, y, w, h } = caixa(escolhida, previa.width, previa.height);
  ctx.strokeStyle = ctx.fillStyle = '#6fc2b5';
  ctx.lineWidth = 2 * e;
  if (ajustandoFoto) ctx.setLineDash([8 * e, 6 * e]); // tracejado: agora se mexe na foto
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);
  if (ajustandoFoto) return;
  ctx.beginPath();
  ctx.arc(x + w, y + h, 9 * e, 0, Math.PI * 2); // alça de tamanho
  ctx.fill();
}

// a lista de miniaturas e os botões acompanham a escolha
function atualizarMural() {
  $('lista-mural').replaceChildren(...pecas.map((peca, i) => {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.setAttribute('aria-label', `Foto ${i + 1}`);
    botao.setAttribute('aria-pressed', peca === escolhida);
    botao.append(peca.miniatura);
    botao.addEventListener('click', () => { selecionar(peca); atualizarMural(); });
    return botao;
  }));
  const posicao = pecas.indexOf(escolhida);
  $('tamanho-mural').disabled = $('remover-peca').disabled = !escolhida;
  $('frente-peca').disabled = !escolhida || posicao === pecas.length - 1;
  $('tras-peca').disabled = !escolhida || posicao === 0;
  $('numero-mural').disabled = !escolhida;
  mostrarTamanhoDaPeca();
  $('gerar-mural').disabled = !pecas.length;
  $('grade-mural').disabled = pecas.length < 2;
  $('grade-mural').textContent = antesDaGrade ? 'Desfazer grade' : 'Organizar em grade';
  ajustandoFoto &&= !!escolhida;
  $('enquadrar-peca').disabled = !escolhida;
  $('enquadrar-peca').setAttribute('aria-pressed', ajustandoFoto);
  $('enquadrar-peca').textContent = ajustandoFoto ? 'Concluir' : 'Enquadrar foto';
  // os controles do quadro dão lugar aos da foto, sem a janela mudar de altura
  for (const id of ['linha-tamanho', 'linha-ordem']) $(id).hidden = ajustandoFoto;
  for (const id of ['linha-zoom', 'linha-recorte']) $(id).hidden = !ajustandoFoto;
  if (ajustandoFoto) mostrarZoomDaPeca();
  desenharPrevia();
}

function mostrarTamanhoDaPeca() {
  const valor = escolhida ? Math.round(escolhida.largura * 100) : '';
  $('tamanho-mural').value = valor || 50;
  $('numero-mural').value = valor;
}

// depois de um ajuste à mão, não há mais uma grade para desfazer
function esquecerGrade() {
  if (!antesDaGrade) return;
  antesDaGrade = null;
  $('grade-mural').textContent = 'Organizar em grade';
}

function mudarTamanho(porcento) {
  if (!escolhida || !porcento) return;
  esquecerGrade();
  escolhida.largura = prenderNoMural(porcento, 10, 200) / 100;
  desenharPrevia();
}

// ---------- Enquadramento de uma foto ----------
function mostrarZoomDaPeca() {
  $('zoom-mural').min = Math.floor(zoomDaFotoInteira(escolhida) * 100);
  $('zoom-mural').value = Math.round((escolhida.zoom ?? 1) * 100);
  $('valor-zoom-mural').textContent = `${$('zoom-mural').value}%`;
}

function ajustarZoom(zoom) {
  escolhida.zoom = prenderNoMural(zoom, zoomDaFotoInteira(escolhida), 4);
  mostrarZoomDaPeca();
  desenharPrevia();
}

// move a foto dentro do quadro, em pixels da prévia
function moverFoto(dx, dy) {
  const c = caixa(escolhida, previa.width, previa.height);
  const dentro = fotoNoQuadro(escolhida, c.w, c.h);
  const sobraX = c.w - dentro.w, sobraY = c.h - dentro.h; // negativa quando a foto passa do quadro
  if (Math.abs(sobraX) > 0.5) escolhida.focoX = prenderNoMural((dentro.x + dx) / sobraX, 0, 1);
  if (Math.abs(sobraY) > 0.5) escolhida.focoY = prenderNoMural((dentro.y + dy) / sobraY, 0, 1);
  desenharPrevia();
}

function alternarEnquadramento() {
  ajustandoFoto = !ajustandoFoto && !!escolhida;
  // uma foto sem recorte ganha um quadro do próprio tamanho: nada muda até ser ajustada
  if (ajustandoFoto) escolhida.corte ??= proporcaoDaPeca(escolhida);
  avisoDoMural(ajustandoFoto ? 'Arraste a foto para escolher o que aparece e use Aproximar.' : '');
  atualizarMural();
}

// escolher outra foto durante o enquadramento passa a ajustar a nova
function selecionar(peca) {
  escolhida = peca;
  if (ajustandoFoto && peca) peca.corte ??= proporcaoDaPeca(peca);
}

// volta a foto inteira, na proporção dela, cabendo no espaço que o quadro ocupava
function tirarRecorte() {
  if (!escolhida) return;
  esquecerGrade();
  const antes = proporcaoDaPeca(escolhida);
  delete escolhida.corte;
  delete escolhida.zoom;
  delete escolhida.focoX;
  delete escolhida.focoY;
  escolhida.largura *= Math.min(1, proporcaoDaPeca(escolhida) / antes);
  ajustandoFoto = false;
  avisoDoMural('');
  atualizarMural();
}

// ---------- Grade ----------
// Células do mesmo tamanho; cada foto é recortada para encher a sua.
// Com número ímpar a partir de 5, a foto de cima fica no centro, sobre as outras.
function montarGrade() {
  const comDestaque = pecas.length >= 5 && pecas.length % 2 === 1;
  const celulas = pecas.length - (comDestaque ? 1 : 0);
  let colunas = Math.ceil(Math.sqrt(celulas));
  if (celulas === 3 || celulas === 8) colunas = celulas === 3 ? 3 : 4;
  let linhas = Math.ceil(celulas / colunas);
  if (proporcaoDoMural() < 1 && colunas * linhas === celulas) [colunas, linhas] = [linhas, colunas]; // em pé, empilha
  pecas.slice(0, celulas).forEach((peca, i) => {
    const linha = Math.floor(i / colunas);
    const nestaLinha = Math.min(colunas, celulas - linha * colunas); // a última, incompleta, fica centrada
    peca.largura = 1 / colunas;
    peca.corte = proporcaoDoMural() * linhas / colunas;
    peca.x = (i % colunas + 0.5 + (colunas - nestaLinha) / 2) / colunas;
    peca.y = (linha + 0.5) / linhas;
  });
  if (comDestaque) {
    const peca = pecas.at(-1);
    delete peca.corte;
    Object.assign(peca, { x: 0.5, y: 0.5, largura: Math.min(0.38, 0.45 * proporcaoDaPeca(peca) / proporcaoDoMural()) });
  }
}

function alternarGrade() {
  if (antesDaGrade) {
    for (const [peca, antes] of antesDaGrade) Object.assign(peca, antes);
    antesDaGrade = null;
  } else {
    antesDaGrade = pecas.map(peca => [peca, { x: peca.x, y: peca.y, largura: peca.largura, corte: peca.corte, zoom: peca.zoom, focoX: peca.focoX, focoY: peca.focoY }]);
    montarGrade();
  }
  atualizarMural();
}

// ---------- Ímã ----------
// Linhas em que vale a pena alinhar: bordas e meio do mural e das outras fotos
function linhasDeApoio(eixo, l, a) {
  const tamanho = eixo === 'x' ? l : a;
  const linhas = [0, tamanho / 2, tamanho];
  for (const peca of pecas) {
    if (peca === escolhida) continue;
    const c = caixa(peca, l, a);
    const [inicio, lado] = eixo === 'x' ? [c.x, c.w] : [c.y, c.h];
    linhas.push(inicio, inicio + lado / 2, inicio + lado);
  }
  return linhas;
}

// Ao mover: se uma borda ou o meio da foto passa perto de uma linha, encaixa nela
function grudarPosicao(l, a) {
  const limite = IMA * escalaDaPrevia();
  for (const eixo of ['x', 'y']) {
    const c = caixa(escolhida, l, a);
    const [inicio, lado, tamanho] = eixo === 'x' ? [c.x, c.w, l] : [c.y, c.h, a];
    let melhor = null;
    for (const em of linhasDeApoio(eixo, l, a)) {
      for (const borda of [inicio + lado / 2, inicio, inicio + lado]) { // o meio tem preferência
        const falta = em - borda;
        if (Math.abs(falta) < limite && (!melhor || Math.abs(falta) < Math.abs(melhor.falta) - 0.5)) melhor = { falta, em };
      }
    }
    if (!melhor) continue;
    escolhida[eixo] = prenderNoMural(escolhida[eixo] + melhor.falta / tamanho, 0, 1);
    guias.push({ eixo, em: melhor.em });
  }
}

// Ao redimensionar: encaixa na largura de outra foto ou numa linha de apoio
function grudarTamanho(l, a) {
  const limite = IMA * 2 * escalaDaPrevia();
  const largura = escolhida.largura * l;
  const proporcao = proporcaoDaPeca(escolhida);
  const opcoes = pecas.filter(peca => peca !== escolhida).map(peca => ({ w: peca.largura * l }));
  for (const em of linhasDeApoio('x', l, a)) opcoes.push({ w: (em - escolhida.x * l) * 2, guia: { eixo: 'x', em } });
  for (const em of linhasDeApoio('y', l, a)) opcoes.push({ w: (em - escolhida.y * a) * 2 * proporcao, guia: { eixo: 'y', em } });
  const perto = opcoes.filter(o => o.w > 0 && Math.abs(o.w - largura) < limite)
    .sort((um, outro) => Math.abs(um.w - largura) - Math.abs(outro.w - largura))[0];
  if (!perto) return;
  escolhida.largura = prenderNoMural(perto.w / l, 0.1, 2);
  if (perto.guia) guias.push(perto.guia);
}

function criarPeca(imagem) {
  esquecerGrade();
  const miniatura = document.createElement('canvas');
  miniatura.width = miniatura.height = 48;
  const lado = Math.min(imagem.width, imagem.height);
  miniatura.getContext('2d').drawImage(imagem, (imagem.width - lado) / 2, (imagem.height - lado) / 2, lado, lado, 0, 0, 48, 48);
  const primeira = !pecas.length;
  if (primeira) proporcaoOriginal = imagem.width / imagem.height;
  const [x, y] = primeira ? [0.5, 0.5] : LUGARES[(pecas.length - 1) % LUGARES.length];
  escolhida = { imagem, miniatura, x, y, largura: primeira ? 1 : 0.5 };
  // a primeira enche o mural sem passar da altura
  if (primeira) escolhida.largura = Math.min(1, imagem.width / imagem.height / proporcaoDoMural());
  pecas.push(escolhida);
}

async function reduzida(origem) {
  const imagem = await createImageBitmap(origem);
  const escala = LADO_DA_PECA / Math.max(imagem.width, imagem.height);
  if (escala >= 1) return imagem;
  const menor = await createImageBitmap(imagem, {
    resizeWidth: Math.round(imagem.width * escala),
    resizeHeight: Math.round(imagem.height * escala),
    resizeQuality: 'high',
  });
  imagem.close();
  return menor;
}

async function adicionarFotos(arquivos) {
  let falhas = 0;
  let sobraram = 0;
  for (const arquivo of arquivos) { // uma de cada vez, para manter a ordem escolhida
    if (pecas.length >= MAXIMO_DE_PECAS) { sobraram++; continue; }
    try {
      criarPeca(await reduzida(arquivo));
      atualizarMural();
    } catch {
      falhas++;
    }
  }
  avisoDoMural([
    falhas && `${falhas} arquivo(s) não puderam ser abertos.`,
    sobraram && `O mural aceita até ${MAXIMO_DE_PECAS} fotos.`,
  ].filter(Boolean).join(' '));
}

function remover() {
  const posicao = pecas.indexOf(escolhida);
  if (posicao < 0) return;
  esquecerGrade();
  pecas.splice(posicao, 1)[0].imagem.close();
  escolhida = pecas[Math.min(posicao, pecas.length - 1)] ?? null;
  atualizarMural();
}

// Põe a peça em outra posição da ordem. Com a grade ativa, as fotos trocam de quadro junto
// (a última é a do centro); fora dela, muda só quem fica por cima.
function reordenar(peca, para) {
  const de = pecas.indexOf(peca);
  if (de < 0 || para < 0 || para >= pecas.length || de === para) return;
  pecas.splice(de, 1);
  pecas.splice(para, 0, peca);
  if (antesDaGrade) montarGrade();
  atualizarMural();
}

// uma posição para cima (+1) ou para baixo (-1)
const mudarOrdem = passo => reordenar(escolhida, pecas.indexOf(escolhida) + passo);

// ---------- Arrastar miniaturas ----------
const listaDoMural = $('lista-mural');
let miniatura = null; // a que está sendo segurada

listaDoMural.addEventListener('pointerdown', evento => {
  const botao = evento.target.closest('button');
  if (!botao || evento.button !== 0) return;
  const peca = pecas[[...listaDoMural.children].indexOf(botao)];
  miniatura = { peca, x: evento.clientX, y: evento.clientY, arrastando: false };
});

listaDoMural.addEventListener('pointermove', evento => {
  if (!miniatura) return;
  if (!miniatura.arrastando) {
    // um pequeno tremor ainda é um clique
    if (Math.hypot(evento.clientX - miniatura.x, evento.clientY - miniatura.y) < 6) return;
    miniatura.arrastando = true;
    // a lista segura o ponteiro, porque os botões são recriados a cada troca
    listaDoMural.setPointerCapture(evento.pointerId);
    selecionar(miniatura.peca);
    atualizarMural();
  }
  const sob = document.elementFromPoint(evento.clientX, evento.clientY)?.closest('#lista-mural button');
  if (sob) reordenar(miniatura.peca, [...listaDoMural.children].indexOf(sob));
});

for (const fim of ['pointerup', 'pointercancel']) addEventListener(fim, () => { miniatura = null; });

function moverPara(x, y) {
  esquecerGrade();
  escolhida.x = prenderNoMural(x, 0, 1); // o centro fica dentro: a foto nunca some do mural
  escolhida.y = prenderNoMural(y, 0, 1);
}

// ---------- Ponteiro (mouse e toque) ----------
function ponto(evento) {
  const r = previa.getBoundingClientRect();
  return {
    x: (evento.clientX - r.left) / r.width * previa.width,
    y: (evento.clientY - r.top) / r.height * previa.height,
  };
}

previa.addEventListener('pointerdown', evento => {
  if (evento.button !== 0) return;
  const p = ponto(evento);
  const { width: l, height: a } = previa;
  previa.setPointerCapture(evento.pointerId);
  if (escolhida && !ajustandoFoto) {
    const c = caixa(escolhida, l, a);
    if (Math.hypot(p.x - c.x - c.w, p.y - c.y - c.h) < 22 * escalaDaPrevia()) {
      // o centro fica parado; a distância até ele diz quanto aumentar
      gesto = { tipo: 'tamanho', distancia: Math.hypot(c.w, c.h) / 2, largura: escolhida.largura };
      return;
    }
  }
  selecionar(pecas.findLast(peca => { // a de cima primeiro
    const c = caixa(peca, l, a);
    return p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h;
  }) ?? null);
  if (!escolhida) gesto = null;
  else if (ajustandoFoto) gesto = { tipo: 'foto', x: p.x, y: p.y };
  else gesto = { tipo: 'mover', dx: escolhida.x - p.x / l, dy: escolhida.y - p.y / a };
  atualizarMural();
});

previa.addEventListener('pointermove', evento => {
  if (!gesto) return;
  const p = ponto(evento);
  const { width: l, height: a } = previa;
  if (gesto.tipo === 'foto') {
    moverFoto(p.x - gesto.x, p.y - gesto.y);
    Object.assign(gesto, { x: p.x, y: p.y });
    return;
  }
  guias = [];
  const solto = evento.altKey; // com Alt, sem ímã: ajuste fino
  if (gesto.tipo === 'mover') {
    moverPara(p.x / l + gesto.dx, p.y / a + gesto.dy);
    if (!solto) grudarPosicao(l, a);
  } else {
    esquecerGrade();
    const distancia = Math.hypot(p.x - escolhida.x * l, p.y - escolhida.y * a);
    escolhida.largura = prenderNoMural(gesto.largura * distancia / gesto.distancia, 0.1, 2);
    if (!solto) grudarTamanho(l, a);
    mostrarTamanhoDaPeca();
  }
  desenharPrevia();
});

for (const fim of ['pointerup', 'pointercancel']) previa.addEventListener(fim, () => {
  gesto = null;
  guias = [];
  desenharPrevia();
});

previa.addEventListener('keydown', evento => {
  if (!escolhida) return;
  const seta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[evento.key];
  if (evento.key === 'Delete') return remover();
  if (!seta) return;
  evento.preventDefault();
  if (ajustandoFoto) return moverFoto(seta[0] * 8, seta[1] * 8);
  moverPara(escolhida.x + seta[0] * 0.01, escolhida.y + seta[1] * 0.01);
  desenharPrevia();
});

// ---------- Botões ----------
async function abrirMural() {
  if (janelaMural.open) return;
  janelaMural.showModal();
  avisoDoMural('');
  // a foto aberta no retrato entra no mural (a não ser que ela já seja o próprio mural)
  if (foto && foto !== fotoVista) {
    fotoVista = foto;
    criarPeca(await reduzida(foto));
  }
  atualizarMural();
}

async function gerarMural() {
  const final = document.createElement('canvas');
  [final.width, final.height] = medidas(LADO_DO_MURAL);
  pintarMural(final.getContext('2d'), final.width, final.height);
  const imagem = await createImageBitmap(final);
  fotoVista = imagem;
  janelaMural.close();
  usarFoto(imagem);
}

$('abrir-mural').addEventListener('click', abrirMural);
$('fechar-mural').addEventListener('click', () => janelaMural.close()); // a montagem fica guardada
$('gerar-mural').addEventListener('click', gerarMural);
$('formato-mural').addEventListener('change', () => {
  if (antesDaGrade) montarGrade(); // as células mudam junto com o formato
  desenharPrevia();
});
$('grade-mural').addEventListener('click', alternarGrade);
$('enquadrar-peca').addEventListener('click', alternarEnquadramento);
$('tirar-recorte').addEventListener('click', tirarRecorte);
$('zoom-mural').addEventListener('input', () => ajustarZoom(Number($('zoom-mural').value) / 100));
$('foto-inteira').addEventListener('click', () => ajustarZoom(zoomDaFotoInteira(escolhida)));
previa.addEventListener('wheel', evento => {
  if (!ajustandoFoto) return;
  evento.preventDefault();
  ajustarZoom((escolhida.zoom ?? 1) * Math.exp(-evento.deltaY * 0.001));
}, { passive: false });
$('remover-peca').addEventListener('click', remover);
$('frente-peca').addEventListener('click', () => mudarOrdem(1));
$('tras-peca').addEventListener('click', () => mudarOrdem(-1));
$('tamanho-mural').addEventListener('input', () => {
  mudarTamanho(Number($('tamanho-mural').value));
  $('numero-mural').value = $('tamanho-mural').value;
});
// digitando, só vale um número já completo; ao sair do campo ele é ajustado aos limites
$('numero-mural').addEventListener('input', () => {
  const valor = Number($('numero-mural').value);
  if (valor < 10 || valor > 200) return;
  mudarTamanho(valor);
  $('tamanho-mural').value = valor;
});
$('numero-mural').addEventListener('change', () => {
  mudarTamanho(Number($('numero-mural').value));
  mostrarTamanhoDaPeca();
});
$('arquivos-mural').addEventListener('change', evento => {
  adicionarFotos([...evento.target.files]);
  evento.target.value = ''; // permite escolher a mesma foto de novo
});

// com o mural aberto, o que for solto entra nele, e não no retrato (app.js)
janelaMural.addEventListener('dragover', evento => { evento.preventDefault(); evento.stopPropagation(); });
janelaMural.addEventListener('drop', evento => {
  evento.preventDefault();
  evento.stopPropagation();
  adicionarFotos([...evento.dataTransfer.files]);
});
