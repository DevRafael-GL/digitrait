// Shaders: programas em GLSL que rodam na placa de vídeo.

// Calcula onde cada número está em cada instante
export const VERTEX_SHADER = `#version 300 es
in vec2 destino;     // posição final no retrato
in vec3 corFoto;     // cor do pixel naquela posição
in vec4 acaso;       // 4 sorteios, para cada número se mover de um jeito
in float digito;
in float destaque;   // 1 = letra da mensagem escondida
uniform float revelar; // 0 = mensagem escondida, 1 = revelada
uniform int animacao;  // qual entrada usar (ordem da lista em animacoes.ts)
uniform float progresso, usarCor, tamanhoPonto, brilho;
uniform vec3 tom;  // cor do estilo escolhido
uniform float porBrilho; // 1 = o desenho do caractere já mostra a sombra (ASCII)
uniform float quantosBase; // caracteres do retrato (os da mensagem vêm depois)
uniform float semNumeros; // 1 = só os quadradinhos de cor
uniform float pixel;  // 1 = modo Pixels
uniform float folga;  // quanto os quadrados cheios passam do próprio espaço
flat out float vSolido;  // 1 = pintar o quadrado inteiro
uniform float tempo;    // segundos
uniform int movimento;  // movimento contínuo (ordem da lista em animacoes.ts)
uniform vec2 tamanho, centro, escala;
uniform vec3 mouse;       // x, y no retrato; z = força, de 0 a 1
uniform float raioMouse;  // alcance do cursor
uniform vec3 som;         // grave, médio e agudo da música, de 0 a 1 (ou mais)
uniform int estiloSom;    // como reagir (ordem da lista em audio.ts)
uniform float barras[16]; // equalizador: volume de cada faixa, de 0 a 1
uniform float aneis[4];   // idade de cada anel, em segundos
uniform float presenca;   // 0 = sem música, 1 = tocando
uniform float forcaSom;   // controle "Reação ao som"
uniform float circulo;    // anéis: tamanho do círculo (1 = o padrão)
out vec3 vCor;
flat out float vDigito;
out float vChegada;  // 0 voando, 1 no lugar

float sorteio(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// Um caractere diferente do atual, escolhido pelo "passo". No ASCII, só o nível vizinho,
// para a sombra não mudar. As letras da mensagem escondida nunca são trocadas.
float trocarCaractere(float atual, float passo) {
  if (destaque > 0.5 || atual >= quantosBase) return atual;
  float r = sorteio(destino + passo * 0.731);
  if (porBrilho > 0.5) return clamp(atual + (r < 0.5 ? -1.0 : 1.0), 0.0, quantosBase - 1.0);
  return mod(atual + 1.0 + floor(r * (quantosBase - 1.0)), quantosBase);
}

void main() {
  float caractere = digito;
  // cada animação define de onde o número sai, quando parte e que caminho faz
  vec2 meio = tamanho * 0.5;
  vec2 rel = destino / tamanho;  // posição de 0 a 1
  float atraso;                  // momento da partida (no máximo 0.55)
  if (animacao == 2)      atraso = 0.4 * (1.0 - rel.y) + 0.15 * acaso.w;                 // chuva: enche de baixo para cima
  else if (animacao == 3) atraso = 0.2 * acaso.w;                                        // explosão: quase todos juntos
  else if (animacao == 4) atraso = 0.4 * length(destino - meio) / length(meio) + 0.1 * acaso.w; // espiral: do centro para fora
  else if (animacao == 5) atraso = 0.52 * rel.x + 0.03 * acaso.w;                        // onda: varre da esquerda para a direita
  else if (animacao == 9) atraso = 0.3 * (1.0 - abs(rel.x - 0.5) * 2.0) + 0.2 * acaso.w;  // encontro: o meio fecha por último
  else                    atraso = 0.35 * rel.x + 0.2 * acaso.w;                         // redemoinho: da esquerda
  float t = clamp((progresso - atraso) / 0.45, 0.0, 1.0);
  float suave = 1.0 - pow(1.0 - t, 3.0);
  vec2 pos;
  float calor = 0.0;             // usado pela explosão e pela onda
  float surge = 1.0;             // 0 = ainda invisível (onda)

  if (animacao == 0) {
    // nenhuma: o retrato já começa formado
    suave = 1.0;
    pos = destino;
  } else if (animacao == 2) {
    // caem de cima, cada um na sua coluna
    suave = t * t * (3.0 - 2.0 * t);
    vec2 origem = vec2(destino.x, destino.y - tamanho.y * (1.1 + acaso.y));
    pos = mix(origem, destino, suave);
  } else if (animacao == 3) {
    // explosão em três tempos: uma bola no centro, o estouro e a volta ao retrato
    float maior = max(tamanho.x, tamanho.y);
    float giroBola = acaso.x * 6.2831;
    vec2 direcao = vec2(cos(giroBola), sin(giroBola));  // sorteada: não repete o desenho da foto
    float carga = smoothstep(0.0, 0.12, progresso);     // a bola se contrai antes de estourar
    vec2 bola = meio + direcao * sqrt(acaso.z) * maior * mix(0.07, 0.025, carga);
    vec2 longe = meio + direcao * 0.75 * acaso.y * maior;

    float estouro = clamp((progresso - 0.12 - 0.03 * acaso.w) / 0.3, 0.0, 1.0);
    pos = mix(bola, longe, 1.0 - pow(1.0 - estouro, 4.0)); // sai rápido e vai freando

    // voltam do centro para fora, fazendo uma curva
    float partida = 0.25 + 0.25 * length(destino - meio) / length(meio) + 0.1 * acaso.w;
    float volta = clamp((progresso - partida) / 0.4, 0.0, 1.0);
    suave = volta * volta * (3.0 - 2.0 * volta);
    vec2 curva = vec2(-direcao.y, direcao.x) * sin(suave * 3.1416) * maior * 0.08;
    pos = mix(pos, destino, suave) + curva;

    calor = (1.0 - suave) * (1.0 - 0.5 * estouro);      // brilho das faíscas
  } else if (animacao == 4) {
    // giram em volta do centro enquanto se aproximam
    float giro = (1.0 - suave) * 5.0;
    mat2 rotacao = mat2(cos(giro), sin(giro), -sin(giro), cos(giro));
    pos = meio + rotacao * (destino - meio) * (1.0 + (1.0 - suave) * (1.5 + acaso.y));
  } else if (animacao == 5) {
    // uma crista atravessa o retrato; cada número sobe e desce até assentar
    float balanco = sin(t * 9.4248) * (1.0 - t);
    pos = destino - vec2((1.0 - suave) * 0.14 * tamanho.x, balanco * 0.11 * tamanho.y);
    if (t <= 0.0) pos = vec2(-1e6);                     // a onda ainda não passou aqui
    surge = smoothstep(0.0, 0.2, t);
    calor = surge * (1.0 - smoothstep(0.1, 0.6, t));    // espuma clara na frente
  } else if (animacao == 6) {
    // das luzes para as sombras: o retrato surge do escuro
    float claridade = dot(corFoto, vec3(0.299, 0.587, 0.114));
    float partida = 0.58 * (1.0 - claridade) + 0.04 * acaso.w;
    t = clamp((progresso - partida) / 0.35, 0.0, 1.0);
    suave = t * t * (3.0 - 2.0 * t);
    pos = meio + (destino - meio) * (1.0 + 0.05 * (1.0 - suave));
    if (t <= 0.0) pos = vec2(-1e6);
    surge = suave;
  } else if (animacao == 7) {
    // digitação: 30 faixas escritas da esquerda para a direita, com um cursor claro
    float idade = progresso - 0.95 * (floor(rel.y * 30.0) + rel.x) / 30.0;
    suave = smoothstep(0.0, 0.02, idade);
    pos = idade > 0.0 ? destino : vec2(-1e6);
    calor = 1.0 - smoothstep(0.0, 0.006, idade);
  } else if (animacao == 8) {
    // blocos: pedaços quadrados voam até o lugar, em ordem sorteada
    vec2 bloco = floor(destino / (tamanho.x / 8.0));
    float sorte = fract(sin(dot(bloco, vec2(12.9898, 78.233))) * 43758.5453);
    t = clamp((progresso - 0.72 * sorte) / 0.27, 0.0, 1.0);
    suave = 1.0 - pow(1.0 - t, 3.0);
    float rumo = fract(sorte * 17.0) * 6.2831;
    pos = destino + vec2(cos(rumo), sin(rumo)) * (1.0 - suave) * tamanho.x * 0.3;
    if (t <= 0.0) pos = vec2(-1e6);
    surge = smoothstep(0.0, 0.3, t);
  } else if (animacao == 9) {
    // encontro: cada metade vem do próprio lado, e a emenda brilha quando as duas se tocam
    float lado = rel.x < 0.5 ? -1.0 : 1.0;
    vec2 origem = destino + vec2(lado * tamanho.x * (0.22 + 0.25 * acaso.y), (acaso.z - 0.5) * tamanho.y * 0.2);
    pos = mix(origem, destino, suave);
    if (t <= 0.0) pos = vec2(-1e6);
    surge = smoothstep(0.0, 0.2, t);
    float emenda = 1.0 - smoothstep(0.0, 0.07, abs(rel.x - 0.5));
    calor = 0.45 * emenda * smoothstep(0.78, 0.9, progresso) * (1.0 - smoothstep(0.9, 1.0, progresso));
  } else if (animacao == 10) {
    // decodificação: os caracteres giram no lugar e vão travando no valor certo, de cima para baixo
    float trava = 0.3 + 0.65 * (0.7 * rel.y + 0.3 * acaso.w);
    suave = smoothstep(trava - 0.02, trava, progresso);
    pos = destino;
    surge = smoothstep(0.0, 0.12, progresso - 0.15 * acaso.x);
    if (progresso < trava) caractere = trocarCaractere(digito, floor(progresso * 45.0 + acaso.z * 7.0));
    else calor = 1.0 - smoothstep(0.0, 0.04, progresso - trava);
  } else {
    // vêm espalhados, com um redemoinho que some na chegada
    float angulo = acaso.x * 6.2831;
    float raio = (0.3 + acaso.y) * max(tamanho.x, tamanho.y);
    vec2 origem = meio + vec2(cos(angulo), sin(angulo)) * raio;
    vec2 giro = vec2(sin(t * 6.0 + acaso.z * 6.28), cos(t * 5.0 + acaso.x * 6.28));
    pos = mix(origem, destino, suave) + giro * (1.0 - suave) * 60.0;
  }

  // movimento contínuo, depois que o número chega
  float luzExtra = 0.0;          // clareia ou escurece o número
  float branco = 0.0;            // 1 = número pintado de branco (borda dos anéis)
  float aumento = 1.0;           // quanto o número cresce para acompanhar um pulso
  if (movimento == 1) {
    // bandeira: uma onda atravessa o retrato, mais forte longe da borda esquerda
    float fase = rel.x * 7.0 + rel.y * 2.0 - tempo * 1.0;
    float forca = suave * (0.35 + 0.65 * rel.x);
    pos += vec2(0.35 * cos(fase), sin(fase)) * forca * 0.007 * tamanho.x;
    luzExtra = 0.07 * forca * cos(fase);
  } else if (movimento == 2) {
    // água: anéis que se abrem a partir do centro e perdem força
    vec2 doCentro = destino - meio;
    float raio = length(doCentro) / tamanho.x;
    float fase = raio * 28.0 - tempo * 2.5;
    float forca = suave * exp(-raio * 2.0);
    if (estiloSom == 2) forca *= 1.0 - presenca; // aí quem faz as ondas são as batidas, mais abaixo
    // no centro a força nasce do zero, senão os números se afastam todos e abrem um buraco
    float nascente = smoothstep(0.0, 0.15, raio);
    pos += doCentro / max(length(doCentro), 0.001) * sin(fase) * forca * nascente * 0.008 * tamanho.x;
    luzExtra = 0.12 * forca * cos(fase);
  } else if (movimento == 3) {
    // respirar: o retrato cresce e encolhe bem devagar
    pos += (destino - meio) * sin(tempo * 1.2) * 0.012 * suave;
  } else if (movimento == 4) {
    // reflexo: uma faixa de luz cruza o retrato de tempos em tempos
    float faixa = rel.x + rel.y * 0.5 - (fract(tempo * 0.2) * 2.6 - 0.5);
    luzExtra = 0.6 * suave * exp(-faixa * faixa * 60.0);
  } else if (movimento == 5) {
    // relevo 3D: o retrato gira de leve; o meio e as partes claras ficam à frente
    vec2 doMeio = (rel - 0.5) * 2.0;
    float claridade = dot(corFoto, vec3(0.299, 0.587, 0.114));
    float fundura = 0.75 * max(1.0 - dot(doMeio, doMeio), 0.0) + 0.12 * claridade - 0.25;
    float angulo = 0.25 * sin(tempo * 0.9) * suave;
    float x = pos.x - meio.x;
    float z = fundura * 0.18 * tamanho.x;
    pos.x = meio.x + x * cos(angulo) + z * sin(angulo);
    pos.y = meio.y + (pos.y - meio.y) * (1.0 + (z * cos(angulo) - x * sin(angulo)) * 0.12 / tamanho.x * suave);
    luzExtra = -0.5 * sin(angulo) * (rel.x - 0.5);
  } else if (movimento == 6) {
    // onda: uma crista atravessa o retrato de tempos em tempos
    float longe = rel.x - (fract(tempo * 0.28) * 1.9 - 0.45);
    float crista = suave * exp(-longe * longe * 70.0);
    pos.y -= crista * 0.035 * tamanho.y;
    luzExtra = 0.35 * crista;
  } else if (movimento == 7) {
    // chuva de código: cada coluna tem uma gota de luz que desce trocando os números
    float coluna = floor(destino.x / 8.0);
    float volta = tempo * (0.14 + 0.22 * sorteio(vec2(coluna, 1.0))) + sorteio(vec2(coluna, 2.0)) - rel.y * 0.8;
    float queda = fract(volta);
    float pinga = step(sorteio(vec2(coluna, floor(volta) + 3.0)), 0.4); // nem toda volta traz uma gota
    float rastro = exp(-queda * 9.0) * suave * pinga; // quanto maior a "queda", mais longe da ponta
    luzExtra = -0.3 * suave + 1.7 * rastro;
    calor = max(calor, 0.8 * exp(-queda * 70.0) * suave * pinga);
    if (queda < 0.2 && pinga > 0.5) caractere = trocarCaractere(digito, floor(tempo * 7.5 + acaso.z * 5.0));
  } else if (movimento == 8) {
    // cintilar: alguns números, sobretudo os claros, piscam como estrelas
    float fase = fract(tempo * (0.19 + 0.26 * acaso.x) + acaso.y);
    float pisca = exp(-pow((fase - 0.5) * 12.0, 2.0)) * step(0.88, acaso.z) * suave;
    float claro = dot(corFoto, vec3(0.299, 0.587, 0.114));
    luzExtra = 2.2 * pisca * (0.3 + claro);
    calor = max(calor, 0.7 * pisca * claro);
  }

  if (estiloSom == 1) {
    // equalizador: 16 colunas que acendem de baixo para cima
    float coluna = rel.x * 16.0;
    float altura = clamp(barras[int(min(coluna, 15.0))] * forcaSom, 0.0, 1.0);
    float aceso = 1.0 - smoothstep(altura - 0.01, altura + 0.01, 1.0 - rel.y);
    float vao = step(0.06, fract(coluna)); // um risco escuro separa as colunas
    float peso = presenca * suave;
    luzExtra += mix(-0.6, 0.15, aceso * vao) * peso;
    pos.y -= aceso * altura * 0.015 * tamanho.y * peso;
  } else if (estiloSom == 2) {
    // anéis: a foto num círculo, com uma borda branca que se deforma com a música
    vec2 doCentro = destino - meio;
    float menor = min(tamanho.x, tamanho.y);
    float longe = length(doCentro) / menor;
    float peso = presenca * suave;
    // o ângulo escolhe a frequência; os dois lados são espelhados, com os graves no alto
    float volta = abs(atan(doCentro.x, -doCentro.y)) / 3.14159;
    float faixa = volta * 15.0;
    int i = int(faixa);
    float altura = mix(barras[i], barras[min(i + 1, 15)], smoothstep(0.0, 1.0, fract(faixa)));
    float giro = atan(doCentro.x, -doCentro.y); // com voltas inteiras, a borda fecha sem emenda
    float ondulado = max(0.65 + 0.3 * sin(giro * 7.0 + tempo * 2.1) * sin(giro * 3.0 - tempo * 1.3) + 0.2 * sin(giro * 19.0 - tempo * 4.0), 0.2);
    float raio = 0.36 * circulo * (1.0 + som.x * 0.04);
    float borda = raio + 0.014 + (altura * 0.075 + som.x * 0.012) * ondulado * forcaSom;

    float dentro = 1.0 - step(raio, longe);
    float naBorda = step(raio, longe) * (1.0 - smoothstep(borda - 0.004, borda + 0.004, longe));
    float fora = 1.0 - dentro - naBorda;
    branco = naBorda * peso;

    // com o movimento Água, cada batida solta uma onda que se afasta pelo fundo
    float eco = 0.0;
    if (movimento == 2) {
      for (int a = 0; a < 4; a++) {
        float passou = longe - raio - aneis[a] * 0.45;
        eco += exp(-passou * passou * 700.0) * exp(-aneis[a] * 1.3) * (1.0 - smoothstep(1.5, 2.0, aneis[a]));
      }
      eco *= fora * forcaSom * peso;
      pos += doCentro / max(length(doCentro), 0.001) * eco * 0.015 * tamanho.x;
    }
    // o fundo escurece para o círculo se destacar; um aro escuro separa a foto da borda
    float aro = dentro * smoothstep(raio - 0.03, raio - 0.015, longe);
    luzExtra += eco * 1.1 - (fora * 0.55 + aro * 0.8) * peso;
    // a foto cresce com a batida dentro de uma moldura parada: o que passaria dela some
    float miolo = raio - 0.02;
    if (longe < miolo) {
      aumento = 1.0 + som.x * 0.06 * peso;
      pos += doCentro * (aumento - 1.0);
      if (longe * aumento > miolo) pos = vec2(-1e6);
    }
  } else {
    // pulso: o grave faz pulsar, o médio ondula e o agudo acende alguns números
    pos += (pos - meio) * som.x * 0.045 * suave;
    pos.y += sin(rel.x * 18.0 - tempo * 6.0) * som.y * 0.012 * tamanho.y * suave;
    float sorteado = step(0.9, fract(acaso.z + floor(tempo * 12.0) * 0.37));
    luzExtra += (som.x * 0.2 + sorteado * som.z * 1.8) * suave;
  }

  // o cursor empurra os números próximos para longe; quando sai, eles voltam
  vec2 afastamento = pos - mouse.xy;
  float distancia = length(afastamento);
  float empurrao = mouse.z * suave * smoothstep(raioMouse, 0.0, distancia);
  pos += afastamento / max(distancia, 0.001) * empurrao * raioMouse * (0.4 + 0.6 * acaso.y);

  gl_Position = vec4((pos - centro) * escala, 0.0, 1.0);
  gl_PointSize = tamanhoPonto * (1.0 + 0.3 * calor);

  float luz = dot(corFoto, vec3(0.299, 0.587, 0.114));
  vec3 tingido = luz * tom;
  // o brilho clareia mais as sombras que as luzes, então nada estoura no branco
  // contraste: o que é quase preto vira preto e as luzes ganham força
  // no modo Pixels a cor é a da foto, sem realce: o brilho padrão (1.2) não altera nada
  vec3 base = mix(tingido, corFoto, usarCor);
  vec3 cor = pixel > 0.5 ? base : clamp((base - 0.05) / 0.82, 0.0, 1.0);
  vCor = pow(cor, vec3((pixel > 0.5 ? 1.2 : 1.0) / brilho));
  // no ASCII quem escurece é o caractere menor; a cor clareia para não escurecer duas vezes
  float maior = max(vCor.r, max(vCor.g, vCor.b));
  vCor *= mix(1.0, 1.0 / max(maior, 0.25), 0.8 * porBrilho * (1.0 - semNumeros));
  vCor *= 1.0 + luzExtra;
  vCor = mix(vCor, vec3(1.0), branco);
  // faíscas na cor do estilo (douradas nas cores da foto), que esfriam na volta
  vec3 faisca = mix(mix(tom, vec3(1.0), 0.35), vec3(1.0, 0.86, 0.62), usarCor);
  vCor = mix(vCor, faisca, 0.85 * calor);
  // antes de travar, na decodificação, a cor é sorteada: a foto ainda é segredo
  if (animacao == 10) {
    vec3 codigo = mix(tom, vec3(0.44, 0.76, 0.71), usarCor) * (0.15 + 0.5 * sorteio(destino + floor(progresso * 22.0)));
    vCor = mix(codigo, vCor, suave);
  }
  vCor *= surge;
  vChegada = suave;
  // a mensagem revelada continua em letras, senão viraria um bloco branco
  vSolido = semNumeros * (1.0 - destaque * step(0.001, revelar));
  vSolido = max(vSolido, step(0.6, branco)); // a borda é cheia, sem preto entre os números
  vDigito = caractere;
  // quando o pulso afasta os quadradinhos, cada um cresce junto para não abrir frestas
  if (estiloSom == 0) aumento = 1.0 + som.x * 0.05;
  gl_PointSize *= aumento;
  // sem números, uma sobra cobre as linhas que o movimento deixaria entre eles
  if (vSolido > 0.5) gl_PointSize *= folga;
  // ao revelar, a mensagem fica branca e o resto do retrato escurece
  vCor = mix(vCor, mix(vCor * 0.18, vec3(1.0), destaque), revelar * suave);
}`;

// Pinta cada número, recortando o desenho dele numa tira de caracteres
export const FRAGMENT_SHADER = `#version 300 es
precision mediump float;
uniform sampler2D tira;
uniform float fundo;  // 0 = preto entre os números
uniform float quantos; // quantos caracteres há na tira
in vec3 vCor;
flat in float vDigito;
in float vChegada;
flat in float vSolido;
out vec4 saida;

void main() {
  vec2 uv = vec2((vDigito + gl_PointCoord.x) / quantos, gl_PointCoord.y);
  float traco = min(texture(tira, uv).a * 2.0, 1.0);
  saida = vec4(vCor, vSolido > 0.5 ? 1.0 : max(traco, fundo * vChegada));
}`;

// ---------- Redução para a tela ----------
// Os números são desenhados numa imagem grande e depois reduzidos aqui. Deixar a
// redução por conta do navegador criava manchas (efeito moiré).

// Um único triângulo que cobre a tela inteira
export const SCREEN_VERTEX_SHADER = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

// Cada pixel da tela é a média de uma área da imagem grande
export const SCREEN_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D imagem;
uniform vec2 area;   // tamanho da área, em fração da imagem
uniform float ganho; // compensa o preto entre números pequenos demais para ler
in vec2 uv;
out vec4 saida;

void main() {
  vec3 soma = vec3(0.0);
  for (int y = 0; y < 8; y++) {
    for (int x = 0; x < 8; x++) {
      vec2 passo = (vec2(x, y) + 0.5) / 8.0 - 0.5;
      soma += texture(imagem, uv + passo * area).rgb;
    }
  }
  saida = vec4(min(soma / 64.0 * ganho, 1.0), 1.0);
}`;

// ---------- Granulado ----------
// Ruído fino e sem cor, como o dos editores de foto. É parado: depende só do lugar.
export const GRAIN_SHADER = `#version 300 es
precision highp float;
uniform vec2 canto;    // onde este bloco começa na imagem inteira (PNG grande)
uniform float altura;  // altura da área de desenho
uniform float celula;  // tamanho do grão, em pixels
uniform float forca;   // o sinal diz se esta passada clareia ou escurece
out vec4 saida;

float sorte(vec2 ponto) {
  uvec2 n = uvec2(ivec2(ponto) + 32768);
  uint h = n.x * 1597334677u ^ n.y * 3812015801u;
  h = (h ^ (h >> 16)) * 2246822519u;
  return float(h >> 8) / 16777216.0;
}

// ruído macio: passa suavemente de um sorteio para o vizinho
float macio(vec2 p) {
  vec2 i = floor(p), f = smoothstep(0.0, 1.0, fract(p));
  return mix(mix(sorte(i), sorte(i + vec2(1, 0)), f.x), mix(sorte(i + vec2(0, 1)), sorte(i + 1.0), f.x), f.y);
}

void main() {
  vec2 p = (canto + vec2(gl_FragCoord.x, altura - gl_FragCoord.y)) / celula;
  // grãos finos com uma irregularidade um pouco maior por baixo
  float ruido = (sorte(floor(p)) - 0.5) * 1.5 + (macio(p * 0.5 + 41.0) - 0.5) * 0.9;
  saida = vec4(vec3(max(ruido * forca, 0.0)), 1.0);
}`;
