// Copiar o retrato como texto, para colar num chat.
// Usa a foto de estado.ts e o aviso de app.ts. Texto não tem cor.
import { amostrar } from './foto.ts';
import { aviso } from './app.ts';
import { $ } from './dom.ts';
import { foto } from './estado.ts';

const RAMPA = ' .:-=+*#%@'; // do mais vazio (sombra) ao mais cheio (luz)

// Monta o retrato em linhas de texto, com a largura pedida
function montarTexto(colunas: number) {
  const amostra = amostrar(foto!, colunas, Number($('nitidez').value) / 100, Number($('contraste').value) / 100);
  const brilho = Number($('brilho').value);
  const linhas: string[] = [];
  // uma letra é mais ou menos duas vezes mais alta que larga: cada uma vale 2 linhas
  for (let y = 0; y < amostra.linhas; y += 2) {
    let linha = '';
    for (let x = 0; x < amostra.colunas; x++) {
      let luz = 0;
      const embaixo = Math.min(y + 1, amostra.linhas - 1);
      for (const l of [y, embaixo]) {
        const i = (l * amostra.colunas + x) * 4;
        const [r, g, b] = amostra.pixels.slice(i, i + 3);
        luz += (0.299 * r + 0.587 * g + 0.114 * b) / 255 / 2;
      }
      const contraste = Math.min(Math.max((luz - 0.05) / 0.82, 0), 1);
      linha += RAMPA[Math.round(Math.pow(contraste, 1 / brilho) * (RAMPA.length - 1))];
    }
    linhas.push(linha.trimEnd());
  }
  return linhas.join('\n').replace(/^\n+|\n+$/g, ''); // sem linhas vazias nas pontas
}

async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    // caminho antigo, para navegadores que negam o de cima
    const caixa = document.createElement('textarea');
    caixa.value = texto;
    (document.querySelector('dialog[open]') ?? document.body).append(caixa); // fora da janela aberta não dá para selecionar
    caixa.select();
    const copiou = document.execCommand('copy');
    caixa.remove();
    if (!copiou) throw new Error('o navegador não deixou copiar');
  }
}

// Liga os controles; chamado por principal.ts
export function iniciar() {
  $('copiar').addEventListener('click', async () => {
    // as três crases fazem WhatsApp, Discord e outros usarem letras de mesma largura
    const texto = '```\n' + montarTexto(Number($<HTMLSelectElement>('largura-texto').value)) + '\n```';
    try {
      await copiar(texto);
      aviso(`Texto copiado (${texto.length.toLocaleString('pt-BR')} caracteres). Cole no chat.`);
    } catch (erro) {
      console.error(erro);
      aviso('Não consegui copiar o texto neste navegador.');
    }
  });
}
