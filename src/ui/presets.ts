// Combinações prontas: um toque escolhe cor, caracteres e animações de uma vez.
// Para criar uma nova, basta acrescentar uma linha.
import { $ } from '../core/dom.ts';
import type { AnimationId, MovementId } from '../core/animations.ts';
import type { CharsetId } from '../core/charsets.ts';

// o que um tema pode definir: só o nome e as quatro escolhas são obrigatórios
interface Preset {
  name: string;
  style: string;
  characters: CharsetId;
  entrance: AnimationId;
  movement: MovementId;
  detail?: number;
  brightness?: number;
  contrast?: number;
  sharpness?: number;
  grain?: number;
  background?: boolean;
}

// Todo tema parte destes ajustes, para dar o mesmo resultado não importa o que foi mexido antes.
// Se um tema precisar de outro valor, é só escrever na linha dele.
const DEFAULT_SETTINGS = { detail: 300, brightness: 1.2, contrast: 0, sharpness: 0, grain: 0, background: false };

const PRESETS: Preset[] = [
  { name: 'Clássico', style: 'photo', characters: 'numbers', entrance: 'swirl', movement: 'none' },
  { name: 'Terminal', style: 'terminal', characters: 'binary', entrance: 'typing', movement: 'none' },
  { name: 'Cinema', style: 'gray', characters: 'numbers', entrance: 'fromLights', movement: 'relief3d' },
  { name: 'Oceano', style: 'ice', characters: 'numbers', entrance: 'wave', movement: 'water' },
  { name: 'Retrô', style: 'amber', characters: 'ascii', entrance: 'blocks', movement: 'shine' },
  { name: 'Rosé', style: 'pink', characters: 'letters', entrance: 'spiral', movement: 'breathe' },
];

// Muda os próprios controles, para o painel mostrar o que foi escolhido
function applyPreset(preset: Preset) {
  const { style, characters, entrance, movement, detail, brightness, contrast, sharpness, grain, background } = {
    ...DEFAULT_SETTINGS,
    ...preset,
  };
  const choose = (id: string, value: string | number, event: string) => {
    $(id).value = String(value);
    $(id).dispatchEvent(new Event(event));
  };
  const color = document.querySelector<HTMLInputElement>(`input[name="color-style"][value="${style}"]`)!;
  color.checked = true;
  color.dispatchEvent(new Event('change'));
  $('colored-background').checked = background;
  $('hide-characters').checked = false;
  $('colored-background').dispatchEvent(new Event('input'));
  choose('brightness', brightness, 'input');
  choose('grain', grain, 'input');
  if (Number($('contrast').value) !== contrast) choose('contrast', contrast, 'input');
  if (Number($('sharpness').value) !== sharpness) choose('sharpness', sharpness, 'input');
  // mudar o detalhe recria todos os números: só quando for preciso
  if (Number($('columns').value) !== detail) choose('columns', detail, 'input');
  choose('charset', characters, 'change');
  choose('movement', movement, 'input');
  choose('animation', entrance, 'change'); // por último: recomeça a animação
  markActivePreset();
}

// Um tema fica marcado só enquanto todos os controles estiverem como ele define
function isPresetActive(preset: Preset) {
  const t = { ...DEFAULT_SETTINGS, ...preset };
  return (
    document.querySelector<HTMLInputElement>('input[name="color-style"]:checked')?.value === t.style &&
    $('charset').value === t.characters &&
    $('animation').value === t.entrance &&
    $('movement').value === t.movement &&
    Number($('columns').value) === t.detail &&
    Number($('brightness').value) === t.brightness &&
    Number($('contrast').value) === t.contrast &&
    Number($('sharpness').value) === t.sharpness &&
    Number($('grain').value) === t.grain &&
    $('colored-background').checked === t.background
  );
}

function markActivePreset() {
  [...$('presets').children].forEach((button, i) =>
    button.setAttribute('aria-pressed', String(isPresetActive(PRESETS[i]))),
  );
}

// Liga os controles; chamado por main.ts
export function init() {
  for (const preset of PRESETS) {
    const button = document.createElement('button');
    button.className = 'button';
    button.textContent = preset.name;
    button.addEventListener('click', () => applyPreset(preset));
    $('presets').append(button);
  }

  // qualquer ajuste feito à mão no painel atualiza a marca
  for (const event of ['input', 'change']) document.querySelector('.panel')!.addEventListener(event, markActivePreset);
  markActivePreset();
}
