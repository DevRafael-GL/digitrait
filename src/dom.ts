// Atalhos da página usados em toda parte. Não importa nada, para poder ser importado por todos.

// Os controles são quase todos <input>; quem precisar de outro elemento diz qual: $<HTMLSelectElement>('x')
export const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
export const isTouchScreen = matchMedia('(pointer: coarse)').matches;
