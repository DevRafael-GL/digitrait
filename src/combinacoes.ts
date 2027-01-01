// Combinações prontas: um toque escolhe cor, caracteres e animações de uma vez.
// Para criar uma nova, basta acrescentar uma linha.
import { $ } from './dom.ts';
import type { AnimationId, MovementId } from './animacoes.ts';
import type { CharsetId } from './caracteres.ts';

// o que um tema pode definir: só o nome e as quatro escolhas são obrigatórios
interface Preset {
  name: string;
  style: string;
  characters: CharsetId;
  entrance: AnimationId;
  movement: MovementId;
  detail?: number;
  brilho?: number;
  contraste?: number;
  sharpness?: number;
  grain?: number;
  background?: boolean;
}

// Todo tema parte destes ajustes, para dar o mesmo resultado não importa o que foi mexido antes.
// Se um tema precisar de outro valor, é só escrever na linha dele.
const DEFAULT_SETTINGS = { detail: 300, brilho: 1.2, contraste: 0, sharpness: 0, grain: 0, background: false };

const PRESETS: Preset[] = [
  { name: 'Clássico', style: 'foto', characters: 'numbers', entrance: 'swirl', movement: 'none' },
  { name: 'Terminal', style: 'terminal', characters: 'binary', entrance: 'typing', movement: 'none' },
  { name: 'Cinema', style: 'cinza', characters: 'numbers', entrance: 'fromLights', movement: 'relief3d' },
  { name: 'Oceano', style: 'gelo', characters: 'numbers', entrance: 'wave', movement: 'water' },
  { name: 'Retrô', style: 'ambar', characters: 'ascii', entrance: 'blocks', movement: 'shine' },
  { name: 'Rosé', style: 'rosado', characters: 'letters', entrance: 'spiral', movement: 'breathe' },
];

// Muda os próprios controles, para o painel mostrar o que foi escolhido
function applyPreset(preset: Preset) {
  const { style, characters, entrance, movement, detail, brilho, contraste, sharpness, grain, background } = {
    ...DEFAULT_SETTINGS,
    ...preset,
  };
  const choose = (id: string, value: string | number, event: string) => {
    $(id).value = String(value);
    $(id).dispatchEvent(new Event(event));
  };
  const color = document.querySelector<HTMLInputElement>(`input[name="estilo"][value="${style}"]`)!;
  color.checked = true;
  color.dispatchEvent(new Event('change'));
  $('fundo').checked = background;
  $('sem-numeros').checked = false;
  $('fundo').dispatchEvent(new Event('input'));
  choose('brilho', brilho, 'input');
  choose('granulado', grain, 'input');
  if (Number($('contraste').value) !== contraste) choose('contraste', contraste, 'input');
  if (Number($('nitidez').value) !== sharpness) choose('nitidez', sharpness, 'input');
  // mudar o detalhe recria todos os números: só quando for preciso
  if (Number($('colunas').value) !== detail) choose('colunas', detail, 'input');
  choose('caracteres', characters, 'change');
  choose('movimento', movement, 'input');
  choose('animacao', entrance, 'change'); // por último: recomeça a animação
  markActivePreset();
}

// Um tema fica marcado só enquanto todos os controles estiverem como ele define
function isPresetActive(preset: Preset) {
  const t = { ...DEFAULT_SETTINGS, ...preset };
  return (
    document.querySelector<HTMLInputElement>('input[name="estilo"]:checked')?.value === t.style &&
    $('caracteres').value === t.characters &&
    $('animacao').value === t.entrance &&
    $('movimento').value === t.movement &&
    Number($('colunas').value) === t.detail &&
    Number($('brilho').value) === t.brilho &&
    Number($('contraste').value) === t.contraste &&
    Number($('nitidez').value) === t.sharpness &&
    Number($('granulado').value) === t.grain &&
    $('fundo').checked === t.background
  );
}

function markActivePreset() {
  [...$('combinacoes').children].forEach((button, i) =>
    button.setAttribute('aria-pressed', String(isPresetActive(PRESETS[i]))),
  );
}

// Liga os controles; chamado por principal.ts
export function init() {
  for (const preset of PRESETS) {
    const button = document.createElement('button');
    button.className = 'botao';
    button.textContent = preset.name;
    button.addEventListener('click', () => applyPreset(preset));
    $('combinacoes').append(button);
  }

  // qualquer ajuste feito à mão no painel atualiza a marca
  for (const event of ['input', 'change']) document.querySelector('.painel')!.addEventListener(event, markActivePreset);
  markActivePreset();
}
