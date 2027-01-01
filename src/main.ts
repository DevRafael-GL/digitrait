// Ponto de entrada: o único arquivo que o index.html carrega.
// As funções init() rodam nesta ordem, que decide a ordem dos ouvintes de evento.
import { init as initTabs } from './ui/tabs.ts';
import { init as initSound } from './audio/soundReaction.ts';
import { init as initAppearance } from './ui/appearanceControls.ts';
import { init as initMessage } from './ui/messageControls.ts';
import { init as initPhotoInput } from './ui/photoInput.ts';
import { init as initMusicControls } from './ui/musicControls.ts';
import { init as initCameraGestures } from './ui/cameraGestures.ts';
import { init as initApp } from './app.ts';
import { init as initMural } from './mural/mural.ts';
import { init as initMusicClip } from './audio/musicClip.ts';
import { init as initFraming } from './ui/framingGestures.ts';
import { init as initPresets } from './ui/presets.ts';
import { init as initMenu } from './ui/menu.ts';
import { init as initExport } from './export/exportFiles.ts';
import { init as initVideo } from './export/videoExport.ts';
import { init as initTextExport } from './export/textExport.ts';
import { init as initFullscreen } from './ui/fullscreen.ts';
import { init as initDownloadDialog } from './ui/downloadDialog.ts';

initTabs();
initSound();
initAppearance();
initMessage();
initPhotoInput();
initMusicControls();
initCameraGestures();
initApp();
initMural();
initMusicClip();
initFraming();
initPresets();
initMenu();
initExport();
initVideo();
initTextExport();
initFullscreen();
initDownloadDialog();
