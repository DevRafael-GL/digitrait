// Corte da música: escolher o início e o fim do trecho que toca (e que vai para o vídeo).
// O arquivo não é alterado; a reprodução só fica presa entre os dois pontos.
import { $ } from './dom.ts';
import { musica, trecho, manterNoTrecho } from './musica.ts';

const TRECHO_MINIMO = 1; // segundos

// 83.5 vira "1:23.5"
function emMinutos(segundos: number) {
  const decimos = Math.round(segundos * 10);
  return `${Math.floor(decimos / 600)}:${((decimos % 600) / 10).toFixed(1).padStart(4, '0')}`;
}

export const duracaoDoTrecho = () => Math.min(trecho.fim, musica.duration) - trecho.inicio;

// `mudou` diz qual ponta foi mexida: é a outra que fica parada se elas se cruzarem
function definirTrecho(inicio: number, fim: number, mudou?: string) {
  const total = musica.duration;
  if (!Number.isFinite(total)) return;
  inicio = Math.min(Math.max(inicio, 0), total);
  fim = Math.min(Math.max(fim, 0), total);
  if (mudou === 'inicio') inicio = Math.max(Math.min(inicio, fim - TRECHO_MINIMO), 0);
  else fim = Math.min(Math.max(fim, inicio + TRECHO_MINIMO), total);
  Object.assign(trecho, { inicio, fim });
  $('corte-inicio').value = String(inicio);
  $('corte-fim').value = String(fim);
  $('valor-corte-inicio').textContent = emMinutos(inicio);
  $('valor-corte-fim').textContent = emMinutos(fim);
}

// Liga os controles; chamado por principal.ts
export function iniciar() {
  // música nova: o trecho é ela inteira
  musica.addEventListener('loadedmetadata', () => {
    const total = musica.duration;
    const cortavel = Number.isFinite(total);
    $('corte').hidden = !cortavel; // alguns arquivos não informam a duração
    Object.assign(trecho, { inicio: 0, fim: Infinity });
    if (!cortavel) return;
    for (const id of ['corte-inicio', 'corte-fim']) $(id).max = String(total);
    definirTrecho(0, total);
  });

  musica.addEventListener('timeupdate', () => {
    manterNoTrecho();
    $('posicao-musica').textContent = emMinutos(musica.currentTime);
  });

  for (const ponta of ['inicio', 'fim']) {
    const controle = $(`corte-${ponta}`);
    const aplicar = (valor: number) =>
      definirTrecho(ponta === 'inicio' ? valor : trecho.inicio, ponta === 'fim' ? valor : trecho.fim, ponta);
    // ao soltar, a música pula para perto da ponta mexida, para conferir de ouvido
    const ouvir = () => {
      musica.currentTime = ponta === 'inicio' ? trecho.inicio : Math.max(trecho.fim - 3, trecho.inicio);
    };
    controle.addEventListener('input', () => aplicar(Number(controle.value)));
    controle.addEventListener('change', ouvir);
    // marca a ponta no instante que está tocando
    $(`marcar-${ponta}`).addEventListener('click', () => aplicar(musica.currentTime));
  }
}
