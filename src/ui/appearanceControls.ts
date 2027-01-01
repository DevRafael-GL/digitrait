// Os controles de aparência e animação: listas, cores, controles deslizantes e seus valores.
import { ANIMATIONS, MOVEMENTS } from '../core/animations.ts';
import { CHARSETS } from '../core/charsets.ts';
import { STYLES } from '../core/colorStyles.ts';
import { $, isTouchScreen } from '../core/dom.ts';
import { showUsageHint } from '../core/notice.ts';
import { session } from '../core/state.ts';
import type { ColorStyle } from '../core/types.ts';
import { showExportSize } from '../export/exportSize.ts';
import { fitCanvas } from '../portrait/stage.ts';
import { applyCharacters, rebuildPortrait, updateColors } from './compositionView.ts';
import { replay } from './portraitView.ts';

// arrastar o controle gera dezenas de eventos: as cores são refeitas no máximo uma vez por quadro
let isColorUpdatePending = false;

// os ajustes do mouse só aparecem com o efeito ligado
export function toggleMouseEffect() {
  $('mouse-settings').hidden = !$('react-to-mouse').checked;
  if (session.portrait) showUsageHint();
  session.needsRedraw = true;
}

export function showValues() {
  $('columns-value').textContent = $('columns').value;
  $('contrast-value').textContent = `${$('contrast').value}%`;
  $('sharpness-value').textContent = `${$('sharpness').value}%`;
  $('grain-value').textContent = `${$('grain').value}%`;
  $('brightness-value').textContent = Number($('brightness').value).toFixed(1);
  $('mouse-radius-value').textContent = `${$('mouse-radius').value}%`;
  $('sound-intensity-value').textContent = Number($('sound-intensity').value).toFixed(1);
  $('circle-size-value').textContent = `${$('circle-size').value}%`;
  $('mouse-strength-value').textContent = Number($('mouse-strength').value).toFixed(1);
  $('message-length').textContent = `${$('message').value.length}/200`;
}

// Cria um botão redondo para cada estilo da lista
export function createStyleButtons() {
  for (const option of STYLES) {
    const button = document.createElement('input');
    button.type = 'radio';
    button.name = 'color-style';
    button.value = option.id;
    button.title = option.name;
    button.setAttribute('aria-label', option.name);
    button.style.setProperty(
      '--swatch',
      option.usesPhotoColors
        ? 'conic-gradient(#e66, #ec5, #6c6, #5ad, #a7e, #e66)'
        : `rgb(${option.tint.map(v => Math.round(v * 225)).join(',')})`,
    );
    button.addEventListener('change', () => chooseStyle(option));
    $('color-styles').append(button);
  }
  // o navegador pode lembrar a marcação ao recarregar
  const checked = document.querySelector<HTMLInputElement>('input[name="color-style"]:checked');
  const initial = STYLES.find(o => o.id === checked?.value) ?? STYLES[0];
  document.querySelector<HTMLInputElement>(`input[value="${initial.id}"]`)!.checked = true;
  chooseStyle(initial);
}

function chooseStyle(option: ColorStyle) {
  session.style = option;
  $('color-style-value').textContent = option.name;
  session.needsRedraw = true;
}

// Liga os controles; chamado por main.ts
export function init() {
  if (isTouchScreen) $('columns').max = '480';

  // "Nenhuma" vem no topo da lista, mas a entrada padrão continua sendo o Redemoinho
  for (const { id, label } of ANIMATIONS)
    $<HTMLSelectElement>('animation').add(new Option(label, id, id === 'swirl', id === 'swirl'));
  for (const { id, label } of MOVEMENTS) $<HTMLSelectElement>('movement').add(new Option(label, id));
  $<HTMLSelectElement>('animation').addEventListener('change', () => {
    if (session.portrait) replay();
  });
  for (const { id, label } of CHARSETS) $<HTMLSelectElement>('charset').add(new Option(label, id));
  $<HTMLSelectElement>('charset').addEventListener('change', applyCharacters);
  $('custom-text').addEventListener('input', applyCharacters);
  $('columns').addEventListener('input', () => {
    showValues();
    if (session.photo) rebuildPortrait();
  });
  for (const id of ['contrast', 'sharpness']) {
    $(id).addEventListener('input', () => {
      showValues();
      if (!session.photo || isColorUpdatePending) return;
      isColorUpdatePending = true;
      requestAnimationFrame(() => {
        isColorUpdatePending = false;
        updateColors();
      });
    });
  }
  for (const id of ['brightness', 'grain', 'mouse-radius', 'mouse-strength', 'sound-intensity', 'circle-size'])
    $(id).addEventListener('input', showValues);
  $('replay').addEventListener('click', replay);
  $('react-to-mouse').addEventListener('change', toggleMouseEffect);
  for (const id of [
    'brightness',
    'grain',
    'mouse-radius',
    'mouse-strength',
    'colored-background',
    'hide-characters',
    'movement',
  ])
    $(id).addEventListener('input', () => {
      session.needsRedraw = true;
    });
  addEventListener('resize', fitCanvas);
  for (const button of document.querySelectorAll<HTMLInputElement>('input[name="quality"]'))
    button.addEventListener('change', showExportSize);
}
