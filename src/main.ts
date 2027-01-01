// Ponto de entrada: o único arquivo que o index.html carrega.
// Os iniciar() rodam nesta ordem, que decide a ordem dos ouvintes de evento.
import { init as abas } from './ui/tabs.ts';
import { init as audio } from './audio/soundReaction.ts';
import { init as app } from './app.ts';
import { init as mural } from './mural/mural.ts';
import { init as crop } from './audio/musicClip.ts';
import { init as enquadrar } from './ui/framingGestures.ts';
import { init as combinacoes } from './ui/presets.ts';
import { init as menu } from './ui/menu.ts';
import { init as exportFile } from './export/exportFiles.ts';
import { init as video } from './export/videoExport.ts';
import { init as text } from './export/textExport.ts';
import { init as telacheia } from './ui/fullscreen.ts';
import { init as download } from './ui/downloadDialog.ts';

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
