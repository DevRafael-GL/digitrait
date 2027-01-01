// Mensagem escondida: escrita no meio dos caracteres do retrato, só aparece
// para quem aproxima, ou quando é revelada.
import type { Particulas, Ponto } from './tipos.ts';
import { separarCaracteres } from './caracteres.ts';
import { CELULA } from './particulas.ts';

const LUZ_DA_CELULA = [0.299, 0.587, 0.114];

// Quebra a mensagem em linhas de no máximo `largura` caracteres, sem cortar palavras
function quebrarLinhas(texto: string, largura: number) {
  const linhas: string[][] = [];
  let linha: string[] = []; // lista de caracteres, para um emoji não ser cortado ao meio
  for (let palavra of texto.split(/\s+/).filter(Boolean).map(separarCaracteres)) {
    while (palavra.length > largura) {
      // palavra maior que a linha: aí não há jeito
      if (linha.length) {
        linhas.push(linha);
        linha = [];
      }
      linhas.push(palavra.slice(0, largura));
      palavra = palavra.slice(largura);
    }
    const junta = linha.length ? [...linha, ' ', ...palavra] : palavra;
    if (junta.length <= largura) linha = junta;
    else {
      linhas.push(linha);
      linha = palavra;
    }
  }
  if (linha.length) linhas.push(linha);
  return linhas;
}

// Procura a área mais clara do retrato (de preferência perto do meio) para o bloco
function acharLugar(cores: Float32Array, colunas: number, linhas: number, largura: number, altura: number) {
  let melhor = { x: 0, y: 0, nota: -Infinity };
  for (let y = 0; y <= linhas - altura; y += 2) {
    for (let x = 0; x <= colunas - largura; x += 2) {
      let luz = 0;
      for (let j = 0; j < altura; j++) {
        for (let i = 0; i < largura; i++) {
          const p = ((y + j) * colunas + x + i) * 3;
          for (let c = 0; c < 3; c++) luz += cores[p + c] * LUZ_DA_CELULA[c];
        }
      }
      const longe = Math.hypot((x + largura / 2) / colunas - 0.5, (y + altura / 2) / linhas - 0.5);
      const nota = luz / (largura * altura) - 0.4 * longe;
      if (nota > melhor.nota) melhor = { x, y, nota };
    }
  }
  return melhor;
}

// Escreve a mensagem no retrato. Os caracteres dela entram no fim da tira.
// Devolve a tira completa e o bloco ocupado (em células), ou null se não há mensagem.
// `lugar` é o ponto escolhido (de 0 a 1 na largura e na altura); sem ele, é automático
export function esconderMensagem(retrato: Particulas, letras: string[], texto: string, lugar: Ponto | null) {
  const [destaque] = retrato.atributos.destaque;
  destaque.fill(0);
  const colunas = retrato.largura / CELULA;
  const linhas = retrato.altura / CELULA;
  const frase = texto.trim();
  if (!frase) return { tira: letras, bloco: null };

  const largura = Math.min(Math.max(Math.ceil(Math.sqrt(frase.length * 3)), 12), 28, colunas);
  // uma linha sim, outra não, para dar para ler
  const escritas = quebrarLinhas(frase, largura).slice(0, Math.ceil(linhas / 2));
  const altura = escritas.length * 2 - 1;
  // centraliza o bloco no ponto escolhido, sem deixá-lo sair do retrato
  const prender = (valor: number, maximo: number) => Math.min(Math.max(Math.round(valor), 0), maximo);
  const posicaoDoBloco = lugar
    ? {
        x: prender(lugar.x * colunas - largura / 2, colunas - largura),
        y: prender(lugar.y * linhas - altura / 2, linhas - altura),
      }
    : acharLugar(retrato.atributos.corFoto[0], colunas, linhas, largura, altura);
  const bloco = { ...posicaoDoBloco, largura, altura };

  const tira = [...letras];
  const posicao = new Map<string, number>();
  const [digito] = retrato.atributos.digito;
  escritas.forEach((linha, n) => {
    const sobra = Math.floor((largura - linha.length) / 2); // centraliza
    for (let i = 0; i < linha.length; i++) {
      const letra = linha[i];
      if (letra === ' ') continue; // o espaço continua com um caractere do retrato
      if (!posicao.has(letra)) posicao.set(letra, tira.push(letra) - 1);
      const p = (bloco.y + n * 2) * colunas + bloco.x + sobra + i;
      digito[p] = posicao.get(letra)!;
      destaque[p] = 1;
    }
  });
  return { tira, bloco };
}
