// Ponto de entrada: o único arquivo que o index.html carrega.
// Os iniciar() rodam nesta ordem, que decide a ordem dos ouvintes de evento.
import { init as abas } from './abas.ts';
import { init as audio } from './audio.ts';
import { init as app } from './app.ts';
import { init as mural } from './mural/mural.ts';
import { init as crop } from './corte.ts';
import { init as enquadrar } from './enquadrar.ts';
import { init as combinacoes } from './combinacoes.ts';
import { init as menu } from './menu.ts';
import { init as exportFile } from './exportar.ts';
import { init as video } from './video.ts';
import { init as text } from './texto.ts';
import { init as telacheia } from './telacheia.ts';
import { init as download } from './baixar.ts';

abas();
audio();
app();
mural();
crop();
enquadrar();
combinacoes();
menu();
exportFile();
video();
text();
telacheia();
download();
