// Ponto de entrada: o único arquivo que o index.html carrega.
// Os iniciar() rodam nesta ordem, que decide a ordem dos ouvintes de evento.
import { iniciar as abas } from './abas.js';
import { iniciar as audio } from './audio.js';
import { iniciar as app } from './app.js';
import { iniciar as mural } from './mural.js';
import { iniciar as corte } from './corte.js';
import { iniciar as enquadrar } from './enquadrar.js';
import { iniciar as combinacoes } from './combinacoes.js';
import { iniciar as menu } from './menu.js';
import { iniciar as exportar } from './exportar.js';
import { iniciar as video } from './video.js';
import { iniciar as texto } from './texto.js';
import { iniciar as telacheia } from './telacheia.js';
import { iniciar as baixar } from './baixar.js';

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
