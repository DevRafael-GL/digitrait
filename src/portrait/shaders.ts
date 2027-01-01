// Shaders: programas em GLSL que rodam na placa de vídeo.

// Calcula onde cada número está em cada instante
export const VERTEX_SHADER = `#version 300 es
in vec2 destination;  // posição final no retrato
in vec3 photoColor;   // cor do pixel naquela posição
in vec4 randomness;   // 4 sorteios, para cada número se mover de um jeito
in float digit;
in float highlight;     // 1 = letra da mensagem escondida
uniform float reveal;   // 0 = mensagem escondida, 1 = revelada
uniform int animation;  // qual entrada usar (ordem da lista em animations.ts)
uniform float progress, usePhotoColor, pointSize, brightness;
uniform vec3 tint;                // cor do estilo escolhido
uniform float byBrightness;       // 1 = o desenho do caractere já mostra a sombra (ASCII)
uniform float portraitCharCount;  // caracteres do retrato (os da mensagem vêm depois)
uniform float hideNumbers;        // 1 = só os quadradinhos de cor
uniform float isPixelMode;        // 1 = modo Pixels
uniform float overlap;            // quanto os quadrados cheios passam do próprio espaço
flat out float vSolid;            // 1 = pintar o quadrado inteiro
uniform float time;               // segundos
uniform int movement;             // movimento contínuo (ordem da lista em animations.ts)
uniform vec2 portraitSize, cameraCenter, viewScale;
uniform vec3 mouse;            // x, y no retrato; z = força, de 0 a 1
uniform float mouseRadius;     // alcance do cursor
uniform vec3 soundLevels;      // grave, médio e agudo da música, de 0 a 1 (ou mais)
uniform int soundStyle;        // como reagir (ordem da lista em soundReaction.ts)
uniform float bars[16];        // equalizador: volume de cada faixa, de 0 a 1
uniform float ringAges[4];     // idade de cada anel, em segundos
uniform float presence;        // 0 = sem música, 1 = tocando
uniform float soundIntensity;  // controle "Reação ao som"
uniform float circleSize;      // anéis: tamanho do círculo (1 = o padrão)
out vec3 vColor;
flat out float vDigit;
out float vArrival;  // 0 voando, 1 no lugar

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// Um caractere diferente do atual, escolhido pelo "tick". No ASCII, só o nível vizinho,
// para a sombra não mudar. As letras da mensagem escondida nunca são trocadas.
float swapCharacter(float current, float tick) {
  if (highlight > 0.5 || current >= portraitCharCount) return current;
  float r = hash(destination + tick * 0.731);
  if (byBrightness > 0.5) return clamp(current + (r < 0.5 ? -1.0 : 1.0), 0.0, portraitCharCount - 1.0);
  return mod(current + 1.0 + floor(r * (portraitCharCount - 1.0)), portraitCharCount);
}

void main() {
  float character = digit;
  // cada animação define de onde o número sai, quando parte e que caminho faz
  vec2 middle = portraitSize * 0.5;
  vec2 relative = destination / portraitSize;                                                                 // posição de 0 a 1
  float delay;                                                                                                // momento da partida (no máximo 0.55)
  if (animation == 2)      delay = 0.4 * (1.0 - relative.y) + 0.15 * randomness.w;                            // chuva: enche de baixo para cima
  else if (animation == 3) delay = 0.2 * randomness.w;                                                        // explosão: quase todos juntos
  else if (animation == 4) delay = 0.4 * length(destination - middle) / length(middle) + 0.1 * randomness.w;  // espiral: do centro para fora
  else if (animation == 5) delay = 0.52 * relative.x + 0.03 * randomness.w;                                   // onda: varre da esquerda para a direita
  else if (animation == 9) delay = 0.3 * (1.0 - abs(relative.x - 0.5) * 2.0) + 0.2 * randomness.w;            // encontro: o meio fecha por último
  else                    delay = 0.35 * relative.x + 0.2 * randomness.w;                                     // redemoinho: da esquerda
  float t = clamp((progress - delay) / 0.45, 0.0, 1.0);
  float eased = 1.0 - pow(1.0 - t, 3.0);
  vec2 pos;
  float heat = 0.0;    // usado pela explosão e pela onda
  float appear = 1.0;  // 0 = ainda invisível (onda)

  if (animation == 0) {
    // nenhuma: o retrato já começa formado
    eased = 1.0;
    pos = destination;
  } else if (animation == 2) {
    // caem de cima, cada um na sua coluna
    eased = t * t * (3.0 - 2.0 * t);
    vec2 origin = vec2(destination.x, destination.y - portraitSize.y * (1.1 + randomness.y));
    pos = mix(origin, destination, eased);
  } else if (animation == 3) {
    // explosão em três tempos: uma bola no centro, o estouro e a volta ao retrato
    float largest = max(portraitSize.x, portraitSize.y);
    float ballAngle = randomness.x * 6.2831;
    vec2 direction = vec2(cos(ballAngle), sin(ballAngle));  // sorteada: não repete o desenho da foto
    float charge = smoothstep(0.0, 0.12, progress);         // a bola se contrai antes de estourar
    vec2 ball = middle + direction * sqrt(randomness.z) * largest * mix(0.07, 0.025, charge);
    vec2 farPoint = middle + direction * 0.75 * randomness.y * largest;

    float burst = clamp((progress - 0.12 - 0.03 * randomness.w) / 0.3, 0.0, 1.0);
    pos = mix(ball, farPoint, 1.0 - pow(1.0 - burst, 4.0));  // sai rápido e vai freando

    // voltam do centro para fora, fazendo uma curva
    float departure = 0.25 + 0.25 * length(destination - middle) / length(middle) + 0.1 * randomness.w;
    float turn = clamp((progress - departure) / 0.4, 0.0, 1.0);
    eased = turn * turn * (3.0 - 2.0 * turn);
    vec2 curve = vec2(-direction.y, direction.x) * sin(eased * 3.1416) * largest * 0.08;
    pos = mix(pos, destination, eased) + curve;

    heat = (1.0 - eased) * (1.0 - 0.5 * burst);  // brilho das faíscas
  } else if (animation == 4) {
    // giram em volta do centro enquanto se aproximam
    float swirl = (1.0 - eased) * 5.0;
    mat2 rotation = mat2(cos(swirl), sin(swirl), -sin(swirl), cos(swirl));
    pos = middle + rotation * (destination - middle) * (1.0 + (1.0 - eased) * (1.5 + randomness.y));
  } else if (animation == 5) {
    // uma crista atravessa o retrato; cada número sobe e desce até assentar
    float bounce = sin(t * 9.4248) * (1.0 - t);
    pos = destination - vec2((1.0 - eased) * 0.14 * portraitSize.x, bounce * 0.11 * portraitSize.y);
    if (t <= 0.0) pos = vec2(-1e6);  // a onda ainda não passou aqui
    appear = smoothstep(0.0, 0.2, t);
    heat = appear * (1.0 - smoothstep(0.1, 0.6, t));  // espuma clara na frente
  } else if (animation == 6) {
    // das luzes para as sombras: o retrato surge do escuro
    float lightness = dot(photoColor, vec3(0.299, 0.587, 0.114));
    float departure = 0.58 * (1.0 - lightness) + 0.04 * randomness.w;
    t = clamp((progress - departure) / 0.35, 0.0, 1.0);
    eased = t * t * (3.0 - 2.0 * t);
    pos = middle + (destination - middle) * (1.0 + 0.05 * (1.0 - eased));
    if (t <= 0.0) pos = vec2(-1e6);
    appear = eased;
  } else if (animation == 7) {
    // digitação: 30 faixas escritas da esquerda para a direita, com um cursor claro
    float age = progress - 0.95 * (floor(relative.y * 30.0) + relative.x) / 30.0;
    eased = smoothstep(0.0, 0.02, age);
    pos = age > 0.0 ? destination : vec2(-1e6);
    heat = 1.0 - smoothstep(0.0, 0.006, age);
  } else if (animation == 8) {
    // blocos: pedaços quadrados voam até o lugar, em ordem sorteada
    vec2 block = floor(destination / (portraitSize.x / 8.0));
    float blockRandom = fract(sin(dot(block, vec2(12.9898, 78.233))) * 43758.5453);
    t = clamp((progress - 0.72 * blockRandom) / 0.27, 0.0, 1.0);
    eased = 1.0 - pow(1.0 - t, 3.0);
    float heading = fract(blockRandom * 17.0) * 6.2831;
    pos = destination + vec2(cos(heading), sin(heading)) * (1.0 - eased) * portraitSize.x * 0.3;
    if (t <= 0.0) pos = vec2(-1e6);
    appear = smoothstep(0.0, 0.3, t);
  } else if (animation == 9) {
    // encontro: cada metade vem do próprio lado, e a emenda brilha quando as duas se tocam
    float side = relative.x < 0.5 ? -1.0 : 1.0;
    vec2 origin = destination + vec2(side * portraitSize.x * (0.22 + 0.25 * randomness.y), (randomness.z - 0.5) * portraitSize.y * 0.2);
    pos = mix(origin, destination, eased);
    if (t <= 0.0) pos = vec2(-1e6);
    appear = smoothstep(0.0, 0.2, t);
    float seam = 1.0 - smoothstep(0.0, 0.07, abs(relative.x - 0.5));
    heat = 0.45 * seam * smoothstep(0.78, 0.9, progress) * (1.0 - smoothstep(0.9, 1.0, progress));
  } else if (animation == 10) {
    // decodificação: os caracteres giram no lugar e vão travando no valor certo, de cima para baixo
    float lockTime = 0.3 + 0.65 * (0.7 * relative.y + 0.3 * randomness.w);
    eased = smoothstep(lockTime - 0.02, lockTime, progress);
    pos = destination;
    appear = smoothstep(0.0, 0.12, progress - 0.15 * randomness.x);
    if (progress < lockTime) character = swapCharacter(digit, floor(progress * 45.0 + randomness.z * 7.0));
    else heat = 1.0 - smoothstep(0.0, 0.04, progress - lockTime);
  } else {
    // vêm espalhados, com um redemoinho que some na chegada
    float angle = randomness.x * 6.2831;
    float radius = (0.3 + randomness.y) * max(portraitSize.x, portraitSize.y);
    vec2 origin = middle + vec2(cos(angle), sin(angle)) * radius;
    vec2 swirl = vec2(sin(t * 6.0 + randomness.z * 6.28), cos(t * 5.0 + randomness.x * 6.28));
    pos = mix(origin, destination, eased) + swirl * (1.0 - eased) * 60.0;
  }

  // movimento contínuo, depois que o número chega
  float extraLight = 0.0;  // clareia ou escurece o número
  float whiteness = 0.0;   // 1 = número pintado de branco (borda dos anéis)
  float growth = 1.0;      // quanto o número cresce para acompanhar um pulso
  if (movement == 1) {
    // bandeira: uma onda atravessa o retrato, mais forte longe da borda esquerda
    float phase = relative.x * 7.0 + relative.y * 2.0 - time * 1.0;
    float strength = eased * (0.35 + 0.65 * relative.x);
    pos += vec2(0.35 * cos(phase), sin(phase)) * strength * 0.007 * portraitSize.x;
    extraLight = 0.07 * strength * cos(phase);
  } else if (movement == 2) {
    // água: anéis que se abrem a partir do centro e perdem força
    vec2 fromCenter = destination - middle;
    float radius = length(fromCenter) / portraitSize.x;
    float phase = radius * 28.0 - time * 2.5;
    float strength = eased * exp(-radius * 2.0);
    if (soundStyle == 2) strength *= 1.0 - presence;  // aí quem faz as ondas são as batidas, mais abaixo
    // no centro a força nasce do zero, senão os números se afastam todos e abrem um buraco
    float rampUp = smoothstep(0.0, 0.15, radius);
    pos += fromCenter / max(length(fromCenter), 0.001) * sin(phase) * strength * rampUp * 0.008 * portraitSize.x;
    extraLight = 0.12 * strength * cos(phase);
  } else if (movement == 3) {
    // respirar: o retrato cresce e encolhe bem devagar
    pos += (destination - middle) * sin(time * 1.2) * 0.012 * eased;
  } else if (movement == 4) {
    // reflexo: uma faixa de luz cruza o retrato de tempos em tempos
    float band = relative.x + relative.y * 0.5 - (fract(time * 0.2) * 2.6 - 0.5);
    extraLight = 0.6 * eased * exp(-band * band * 60.0);
  } else if (movement == 5) {
    // relevo 3D: o retrato gira de leve; o meio e as partes claras ficam à frente
    vec2 fromMiddle = (relative - 0.5) * 2.0;
    float lightness = dot(photoColor, vec3(0.299, 0.587, 0.114));
    float depth = 0.75 * max(1.0 - dot(fromMiddle, fromMiddle), 0.0) + 0.12 * lightness - 0.25;
    float angle = 0.25 * sin(time * 0.9) * eased;
    float x = pos.x - middle.x;
    float z = depth * 0.18 * portraitSize.x;
    pos.x = middle.x + x * cos(angle) + z * sin(angle);
    pos.y = middle.y + (pos.y - middle.y) * (1.0 + (z * cos(angle) - x * sin(angle)) * 0.12 / portraitSize.x * eased);
    extraLight = -0.5 * sin(angle) * (relative.x - 0.5);
  } else if (movement == 6) {
    // onda: uma crista atravessa o retrato de tempos em tempos
    float farPoint = relative.x - (fract(time * 0.28) * 1.9 - 0.45);
    float crest = eased * exp(-farPoint * farPoint * 70.0);
    pos.y -= crest * 0.035 * portraitSize.y;
    extraLight = 0.35 * crest;
  } else if (movement == 7) {
    // chuva de código: cada coluna tem uma gota de luz que desce trocando os números
    float column = floor(destination.x / 8.0);
    float turn = time * (0.14 + 0.22 * hash(vec2(column, 1.0))) + hash(vec2(column, 2.0)) - relative.y * 0.8;
    float fall = fract(turn);
    float drips = step(hash(vec2(column, floor(turn) + 3.0)), 0.4);  // nem toda volta traz uma gota
    float trail = exp(-fall * 9.0) * eased * drips;                  // quanto maior "fall", mais longe da ponta
    extraLight = -0.3 * eased + 1.7 * trail;
    heat = max(heat, 0.8 * exp(-fall * 70.0) * eased * drips);
    if (fall < 0.2 && drips > 0.5) character = swapCharacter(digit, floor(time * 7.5 + randomness.z * 5.0));
  } else if (movement == 8) {
    // cintilar: alguns números, sobretudo os claros, piscam como estrelas
    float phase = fract(time * (0.19 + 0.26 * randomness.x) + randomness.y);
    float twinkle = exp(-pow((phase - 0.5) * 12.0, 2.0)) * step(0.88, randomness.z) * eased;
    float lightTone = dot(photoColor, vec3(0.299, 0.587, 0.114));
    extraLight = 2.2 * twinkle * (0.3 + lightTone);
    heat = max(heat, 0.7 * twinkle * lightTone);
  }

  if (soundStyle == 1) {
    // equalizador: 16 colunas que acendem de baixo para cima
    float column = relative.x * 16.0;
    float barHeight = clamp(bars[int(min(column, 15.0))] * soundIntensity, 0.0, 1.0);
    float lit = 1.0 - smoothstep(barHeight - 0.01, barHeight + 0.01, 1.0 - relative.y);
    float gap = step(0.06, fract(column));  // um risco escuro separa as colunas
    float weight = presence * eased;
    extraLight += mix(-0.6, 0.15, lit * gap) * weight;
    pos.y -= lit * barHeight * 0.015 * portraitSize.y * weight;
  } else if (soundStyle == 2) {
    // anéis: a foto num círculo, com uma borda branca que se deforma com a música
    vec2 fromCenter = destination - middle;
    float smallest = min(portraitSize.x, portraitSize.y);
    float farPoint = length(fromCenter) / smallest;
    float weight = presence * eased;
    // o ângulo escolhe a frequência; os dois lados são espelhados, com os graves no alto
    float turn = abs(atan(fromCenter.x, -fromCenter.y)) / 3.14159;
    float band = turn * 15.0;
    int i = int(band);
    float barHeight = mix(bars[i], bars[min(i + 1, 15)], smoothstep(0.0, 1.0, fract(band)));
    float swirl = atan(fromCenter.x, -fromCenter.y);  // com voltas inteiras, a borda fecha sem emenda
    float wavy = max(0.65 + 0.3 * sin(swirl * 7.0 + time * 2.1) * sin(swirl * 3.0 - time * 1.3) + 0.2 * sin(swirl * 19.0 - time * 4.0), 0.2);
    float radius = 0.36 * circleSize * (1.0 + soundLevels.x * 0.04);
    float rimRadius = radius + 0.014 + (barHeight * 0.075 + soundLevels.x * 0.012) * wavy * soundIntensity;

    float inside = 1.0 - step(radius, farPoint);
    float onRim = step(radius, farPoint) * (1.0 - smoothstep(rimRadius - 0.004, rimRadius + 0.004, farPoint));
    float outside = 1.0 - inside - onRim;
    whiteness = onRim * weight;

    // com o movimento Água, cada batida solta uma onda que se afasta pelo fundo
    float echo = 0.0;
    if (movement == 2) {
      for (int a = 0; a < 4; a++) {
        float passedBy = farPoint - radius - ringAges[a] * 0.45;
        echo += exp(-passedBy * passedBy * 700.0) * exp(-ringAges[a] * 1.3) * (1.0 - smoothstep(1.5, 2.0, ringAges[a]));
      }
      echo *= outside * soundIntensity * weight;
      pos += fromCenter / max(length(fromCenter), 0.001) * echo * 0.015 * portraitSize.x;
    }
    // o fundo escurece para o círculo se destacar; um aro escuro separa a foto da borda
    float darkRing = inside * smoothstep(radius - 0.03, radius - 0.015, farPoint);
    extraLight += echo * 1.1 - (outside * 0.55 + darkRing * 0.8) * weight;
    // a foto cresce com a batida dentro de uma moldura parada: o que passaria dela some
    float core = radius - 0.02;
    if (farPoint < core) {
      growth = 1.0 + soundLevels.x * 0.06 * weight;
      pos += fromCenter * (growth - 1.0);
      if (farPoint * growth > core) pos = vec2(-1e6);
    }
  } else {
    // pulso: o grave faz pulsar, o médio ondula e o agudo acende alguns números
    pos += (pos - middle) * soundLevels.x * 0.045 * eased;
    pos.y += sin(relative.x * 18.0 - time * 6.0) * soundLevels.y * 0.012 * portraitSize.y * eased;
    float picked = step(0.9, fract(randomness.z + floor(time * 12.0) * 0.37));
    extraLight += (soundLevels.x * 0.2 + picked * soundLevels.z * 1.8) * eased;
  }

  // o cursor empurra os números próximos para longe; quando sai, eles voltam
  vec2 pushOffset = pos - mouse.xy;
  float cursorDistance = length(pushOffset);
  float push = mouse.z * eased * smoothstep(mouseRadius, 0.0, cursorDistance);
  pos += pushOffset / max(cursorDistance, 0.001) * push * mouseRadius * (0.4 + 0.6 * randomness.y);

  gl_Position = vec4((pos - cameraCenter) * viewScale, 0.0, 1.0);
  gl_PointSize = pointSize * (1.0 + 0.3 * heat);

  float luma = dot(photoColor, vec3(0.299, 0.587, 0.114));
  vec3 tinted = luma * tint;
  // o brilho clareia mais as sombras que as luzes, então nada estoura no branco
  // contraste: o que é quase preto vira preto e as luzes ganham força
  // no modo Pixels a cor é a da foto, sem realce: o brilho padrão (1.2) não altera nada
  vec3 baseColor = mix(tinted, photoColor, usePhotoColor);
  vec3 color = isPixelMode > 0.5 ? baseColor : clamp((baseColor - 0.05) / 0.82, 0.0, 1.0);
  vColor = pow(color, vec3((isPixelMode > 0.5 ? 1.2 : 1.0) / brightness));
  // no ASCII quem escurece é o caractere menor; a cor clareia para não escurecer duas vezes
  float largest = max(vColor.r, max(vColor.g, vColor.b));
  vColor *= mix(1.0, 1.0 / max(largest, 0.25), 0.8 * byBrightness * (1.0 - hideNumbers));
  vColor *= 1.0 + extraLight;
  vColor = mix(vColor, vec3(1.0), whiteness);
  // faíscas na cor do estilo (douradas nas cores da foto), que esfriam na volta
  vec3 spark = mix(mix(tint, vec3(1.0), 0.35), vec3(1.0, 0.86, 0.62), usePhotoColor);
  vColor = mix(vColor, spark, 0.85 * heat);
  // antes de travar, na decodificação, a cor é sorteada: a foto ainda é segredo
  if (animation == 10) {
    vec3 codeColor = mix(tint, vec3(0.44, 0.76, 0.71), usePhotoColor) * (0.15 + 0.5 * hash(destination + floor(progress * 22.0)));
    vColor = mix(codeColor, vColor, eased);
  }
  vColor *= appear;
  vArrival = eased;
  // a mensagem revelada continua em letras, senão viraria um bloco branco
  vSolid = hideNumbers * (1.0 - highlight * step(0.001, reveal));
  vSolid = max(vSolid, step(0.6, whiteness));  // a borda é cheia, sem preto entre os números
  vDigit = character;
  // quando o pulso afasta os quadradinhos, cada um cresce junto para não abrir frestas
  if (soundStyle == 0) growth = 1.0 + soundLevels.x * 0.05;
  gl_PointSize *= growth;
  // sem números, uma sobra cobre as linhas que o movimento deixaria entre eles
  if (vSolid > 0.5) gl_PointSize *= overlap;
  // ao revelar, a mensagem fica branca e o resto do retrato escurece
  vColor = mix(vColor, mix(vColor * 0.18, vec3(1.0), highlight), reveal * eased);
}`;

// Pinta cada número, recortando o desenho dele numa tira de caracteres
export const FRAGMENT_SHADER = `#version 300 es
precision mediump float;
uniform sampler2D strip;
uniform float backgroundStrength;  // 0 = preto entre os números
uniform float stripCharCount;      // quantos caracteres há na tira
in vec3 vColor;
flat in float vDigit;
in float vArrival;
flat in float vSolid;
out vec4 fragColor;

void main() {
  vec2 uv = vec2((vDigit + gl_PointCoord.x) / stripCharCount, gl_PointCoord.y);
  float stroke = min(texture(strip, uv).a * 2.0, 1.0);
  fragColor = vec4(vColor, vSolid > 0.5 ? 1.0 : max(stroke, backgroundStrength * vArrival));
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
uniform sampler2D image;
uniform vec2 sampleArea;  // tamanho da área, em fração da imagem
uniform float gain;       // compensa o preto entre números pequenos demais para ler
in vec2 uv;
out vec4 fragColor;

void main() {
  vec3 total = vec3(0.0);
  for (int y = 0; y < 8; y++) {
    for (int x = 0; x < 8; x++) {
      vec2 offset = (vec2(x, y) + 0.5) / 8.0 - 0.5;
      total += texture(image, uv + offset * sampleArea).rgb;
    }
  }
  fragColor = vec4(min(total / 64.0 * gain, 1.0), 1.0);
}`;

// ---------- Granulado ----------
// Ruído fino e sem cor, como o dos editores de foto. É parado: depende só do lugar.
export const GRAIN_SHADER = `#version 300 es
precision highp float;
uniform vec2 tileCorner;     // onde este bloco começa na imagem inteira (PNG grande)
uniform float canvasHeight;  // altura da área de desenho
uniform float grainSize;     // tamanho do grão, em pixels
uniform float strength;      // o sinal diz se esta passada clareia ou escurece
out vec4 fragColor;

float randomAt(vec2 point) {
  uvec2 n = uvec2(ivec2(point) + 32768);
  uint h = n.x * 1597334677u ^ n.y * 3812015801u;
  h = (h ^ (h >> 16)) * 2246822519u;
  return float(h >> 8) / 16777216.0;
}

// ruído macio: passa suavemente de um sorteio para o vizinho
float softNoise(vec2 p) {
  vec2 i = floor(p), f = smoothstep(0.0, 1.0, fract(p));
  return mix(mix(randomAt(i), randomAt(i + vec2(1, 0)), f.x), mix(randomAt(i + vec2(0, 1)), randomAt(i + 1.0), f.x), f.y);
}

void main() {
  vec2 p = (tileCorner + vec2(gl_FragCoord.x, canvasHeight - gl_FragCoord.y)) / grainSize;
  // grãos finos com uma irregularidade um pouco maior por baixo
  float grainNoise = (randomAt(floor(p)) - 0.5) * 1.5 + (softNoise(p * 0.5 + 41.0) - 0.5) * 0.9;
  fragColor = vec4(vec3(max(grainNoise * strength, 0.0)), 1.0);
}`;
