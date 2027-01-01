// Corte da música: escolher o início e o fim do trecho que toca (e que vai para o vídeo).
// O arquivo não é alterado; a reprodução só fica presa entre os dois pontos.
import { $ } from '../core/dom.ts';
import { music, clip, keepInClip } from './musicPlayer.ts';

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
  if (movedEdge === 'start') start = Math.max(Math.min(start, end - MIN_CLIP), 0);
  else end = Math.min(Math.max(end, start + MIN_CLIP), total);
  Object.assign(clip, { start, end });
  $('clip-start').value = String(start);
  $('clip-end').value = String(end);
  $('clip-start-value').textContent = formatMinutes(start);
  $('clip-end-value').textContent = formatMinutes(end);
}

// Liga os controles; chamado por main.ts
export function init() {
  // música nova: o trecho é ela inteira
  music.addEventListener('loadedmetadata', () => {
    const total = music.duration;
    const canBeCut = Number.isFinite(total);
    $('clip').hidden = !canBeCut; // alguns arquivos não informam a duração
    Object.assign(clip, { start: 0, end: Infinity });
    if (!canBeCut) return;
    for (const id of ['clip-start', 'clip-end']) $(id).max = String(total);
    setClip(0, total);
  });

  music.addEventListener('timeupdate', () => {
    keepInClip();
    $('music-position').textContent = formatMinutes(music.currentTime);
  });

  for (const edge of ['start', 'end']) {
    const control = $(`clip-${edge}`);
    const apply = (value: number) =>
      setClip(edge === 'start' ? value : clip.start, edge === 'end' ? value : clip.end, edge);
    // ao soltar, a música pula para perto da ponta mexida, para conferir de ouvido
    const listen = () => {
      music.currentTime = edge === 'start' ? clip.start : Math.max(clip.end - 3, clip.start);
    };
    control.addEventListener('input', () => apply(Number(control.value)));
    control.addEventListener('change', listen);
    // marca a ponta no instante que está tocando
    $(`mark-${edge}`).addEventListener('click', () => apply(music.currentTime));
  }
}
