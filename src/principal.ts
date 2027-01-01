// Ponto de entrada: o único arquivo que o index.html carrega.
// Os iniciar() rodam nesta ordem, que decide a ordem dos ouvintes de evento.
import { iniciar as abas } from './abas.ts';
import { iniciar as audio } from './audio.ts';
import { iniciar as app } from './app.ts';
import { iniciar as mural } from './mural/mural.ts';
import { iniciar as corte } from './corte.ts';
import { iniciar as enquadrar } from './enquadrar.ts';
import { iniciar as combinacoes } from './combinacoes.ts';
import { iniciar as menu } from './menu.ts';
import { iniciar as exportar } from './exportar.ts';
import { iniciar as video } from './video.ts';
import { iniciar as texto } from './texto.ts';
import { iniciar as telacheia } from './telacheia.ts';
import { iniciar as baixar } from './baixar.ts';

abas();
audio();
app();
mural();
corte();
enquadrar();
combinacoes();
menu();
exportar();
video();
texto();
telacheia();
baixar();
