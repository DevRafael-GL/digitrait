// Funções pequenas usadas por várias partes do programa. Não importa nenhum outro módulo.

export const pausa = (ms: number) => new Promise(ok => setTimeout(ok, ms));
