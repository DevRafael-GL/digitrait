// Corte da música: escolher o início e o fim do trecho que toca (e que vai para o vídeo).
// O arquivo não é alterado; a reprodução só fica presa entre os dois pontos.
import { $ } from './dom.ts';
import { music, clip, keepInClip } from './musica.ts';

const MIN_CLIP = 1; // segundos

// 83.5 vira "1:23.5"
function formatMinutes(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
}

export const clipDuration = () => Math.min(clip.end, music.duration) - clip.start;

// `needsRedraw` diz qual ponta foi mexida: é a outra que fica parada se elas se cruzarem
function setClip(start: number, end: number, movedEdge?: string) {
  const total = music.duration;
  if (!Number.isFinite(total)) return;
  start = Math.min(Math.max(start, 0), total);
  end = Math.min(Math.max(end, 0), total);
  if (movedEdge === 'inicio') start = Math.max(Math.min(start, end - MIN_CLIP), 0);
  else end = Math.min(Math.max(end, start + MIN_CLIP), total);
  Object.assign(clip, { start, end });
  $('corte-inicio').value = String(start);
  $('corte-fim').value = String(end);
  $('valor-corte-inicio').textContent = formatMinutes(start);
  $('valor-corte-fim').textContent = formatMinutes(end);
}

// Liga os controles; chamado por principal.ts
export function init() {
  // música nova: o trecho é ela inteira
  music.addEventListener('loadedmetadata', () => {
    const total = music.duration;
    const canBeCut = Number.isFinite(total);
    $('corte').hidden = !canBeCut; // alguns arquivos não informam a duração
    Object.assign(clip, { start: 0, end: Infinity });
    if (!canBeCut) return;
    for (const id of ['corte-inicio', 'corte-fim']) $(id).max = String(total);
    setClip(0, total);
  });

  music.addEventListener('timeupdate', () => {
    keepInClip();
    $('posicao-musica').textContent = formatMinutes(music.currentTime);
  });

  for (const edge of ['inicio', 'fim']) {
    const control = $(`corte-${edge}`);
    const apply = (value: number) =>
      setClip(edge === 'inicio' ? value : clip.start, edge === 'fim' ? value : clip.end, edge);
    // ao soltar, a música pula para perto da ponta mexida, para conferir de ouvido
    const listen = () => {
      music.currentTime = edge === 'inicio' ? clip.start : Math.max(clip.end - 3, clip.start);
    };
    control.addEventListener('input', () => apply(Number(control.value)));
    control.addEventListener('change', listen);
    // marca a ponta no instante que está tocando
    $(`marcar-${edge}`).addEventListener('click', () => apply(music.currentTime));
  }
}
