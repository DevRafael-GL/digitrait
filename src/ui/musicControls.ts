// A música: escolher, tocar, pausar e remover.
import { music } from '../audio/musicPlayer.ts';
import { loadAudio, play, removeAudio, SOUND_STYLES } from '../audio/soundReaction.ts';
import { $ } from '../core/dom.ts';
import { showNotice } from '../core/notice.ts';
import { session } from '../core/state.ts';
import { updateMenu } from './menu.ts';
import { openTab } from './tabs.ts';

export function chooseAudio(file?: File) {
  if (!file || session.isExporting || session.isRecording) return;
  loadAudio(file);
  $('music-name').textContent = file.name;
  $('music-settings').hidden = false;
  openTab($('tab-music')); // o arquivo pode ter sido arrastado com outra aba aberta
  session.needsRedraw = true;
  updateMenu();
}

// Liga os controles; chamado por main.ts
export function init() {
  for (const { id, label } of SOUND_STYLES) $<HTMLSelectElement>('sound-style').add(new Option(label, id));
  for (const id of ['sound-style', 'circle-size'])
    $(id).addEventListener('input', () => {
      session.needsRedraw = true;
    });

  $('remove-music').addEventListener('click', () => {
    removeAudio();
    $('music-settings').hidden = true;
    session.needsRedraw = true;
    updateMenu();
  });

  $('music-input').addEventListener('change', e => {
    chooseAudio((e.target as HTMLInputElement).files![0]);
    (e.target as HTMLInputElement).value = ''; // permite escolher o mesmo arquivo de novo
  });
  $('toggle-music').addEventListener('click', () => (music.paused ? play() : music.pause()));
  for (const event of ['play', 'pause']) {
    music.addEventListener(event, () => {
      $('toggle-music').textContent = music.paused ? 'Tocar música' : 'Pausar música';
    });
  }
  music.addEventListener(
    'error',
    () => music.getAttribute('src') && showNotice('Não consegui tocar esse arquivo. Tente um MP3 ou MP4.'),
  );
}
