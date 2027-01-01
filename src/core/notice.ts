// Os avisos curtos que aparecem sobre o retrato.
import { $ } from './dom.ts';

export const showNotice = (text: string) => {
  $('notice').textContent = text;
};

export const showUsageHint = () =>
  showNotice(
    $('react-to-mouse').checked
      ? 'Passe o mouse para afastar os números. Role para aproximar e arraste para mover.'
      : 'Role ou clique para aproximar. Arraste para mover e clique para voltar.',
  );
