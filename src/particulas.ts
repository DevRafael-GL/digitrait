// Transforma os pixels lidos em partículas (os dados de cada número).

import type { Amostra, Caracteres, Particulas } from './tipos.ts';

export const CELULA = 8; // espaço de cada número, nas unidades do retrato

// Copia as cores da foto (0 a 255, com transparência) para as partículas (0 a 1, sem ela)
export function pintarParticulas(corFoto: Float32Array, pixels: Uint8ClampedArray) {
  for (let i = 0; i < corFoto.length / 3; i++) {
    for (let c = 0; c < 3; c++) corFoto[i * 3 + c] = pixels[i * 4 + c] / 255;
  }
}

export function criarParticulas({ colunas, linhas, pixels }: Amostra): Particulas {
  const total = colunas * linhas;
  const destino = new Float32Array(total * 2); // posição final
  const corFoto = new Float32Array(total * 3); // cor do pixel
  const acaso = new Float32Array(total * 4); // sorteios do movimento
  const digito = new Float32Array(total); // qual caractere (preenchido por distribuirCaracteres)
  const destaque = new Float32Array(total); // 1 = letra da mensagem escondida

  for (let i = 0; i < total; i++) {
    destino[i * 2] = ((i % colunas) + 0.5) * CELULA;
    destino[i * 2 + 1] = (Math.floor(i / colunas) + 0.5) * CELULA;
    for (let c = 0; c < 4; c++) acaso[i * 4 + c] = Math.random();
  }

  pintarParticulas(corFoto, pixels);

  return {
    total,
    largura: colunas * CELULA,
    altura: linhas * CELULA,
    atributos: {
      destino: [destino, 2],
      corFoto: [corFoto, 3],
      acaso: [acaso, 4],
      digito: [digito, 1],
      destaque: [destaque, 1],
    },
  };
}

// Escolhe o caractere de cada partícula: sorteado, em sequência para
// formar um texto, ou pelo brilho do ponto (ASCII)
export function distribuirCaracteres(
  { atributos, largura }: Particulas,
  quantos: number,
  { emOrdem, porBrilho }: Pick<Caracteres, 'emOrdem' | 'porBrilho'>,
) {
  const [cores] = atributos.corFoto;
  const [digito] = atributos.digito;
  const colunas = largura / CELULA;
  let inicioDaLinha = 0;
  for (let i = 0; i < digito.length; i++) {
    // cada linha começa num ponto sorteado do texto, para as repetições não formarem listras
    if (i % colunas === 0) inicioDaLinha = Math.floor(Math.random() * quantos);
    if (porBrilho) {
      const luz = 0.299 * cores[i * 3] + 0.587 * cores[i * 3 + 1] + 0.114 * cores[i * 3 + 2];
      const contraste = Math.min(Math.max((luz - 0.05) / 0.82, 0), 1); // o mesmo do shader
      // expoente < 1 clareia os meios-tons; o sorteio mistura os níveis vizinhos,
      // para o degradê não virar degraus
      const nivel = Math.pow(contraste, 0.7) * (quantos - 1);
      digito[i] = Math.floor(nivel + Math.random());
      continue;
    }
    digito[i] = emOrdem ? (inicioDaLinha + (i % colunas)) % quantos : Math.floor(Math.random() * quantos);
  }
}
