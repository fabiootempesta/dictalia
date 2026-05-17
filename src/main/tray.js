const { Tray, Menu, nativeImage, app } = require('electron');
const path = require('path');

let tray = null;
let trayImage = null;

function loadTrayImage() {
  if (trayImage) return trayImage;
  const trayPath = path.join(__dirname, '..', '..', 'build', 'tray.png');
  trayImage = nativeImage.createFromPath(trayPath);
  if (process.platform === 'darwin') trayImage.setTemplateImage(true);
  return trayImage;
}

function buildMenu({ onShow, onToggleRecord, onOpenSettings, onQuit }, state) {
  const isRecording = state === 'recording';
  return Menu.buildFromTemplate([
    { label: 'Abrir Dictalia', click: () => onShow() },
    { type: 'separator' },
    {
      label: isRecording ? 'Parar gravação' : 'Iniciar gravação',
      accelerator: 'Alt+Q',
      click: () => onToggleRecord()
    },
    { label: 'Configurações...', click: () => onOpenSettings() },
    { type: 'separator' },
    { label: 'Sair', click: () => onQuit() }
  ]);
}

function statusLabel(state) {
  switch (state) {
    case 'recording': return 'Gravando...';
    case 'transcribing': return 'Transcrevendo...';
    case 'copied': return 'Texto copiado';
    case 'error': return 'Erro';
    default: return 'Pronto';
  }
}

function createTray(actions) {
  if (tray) return tray;
  tray = new Tray(loadTrayImage());
  tray.setToolTip('Dictalia — Pronto');

  tray.on('click', () => actions.onShow());
  tray.on('double-click', () => actions.onShow());

  tray.setContextMenu(buildMenu(actions, 'idle'));
  return tray;
}

function updateState(actions, state) {
  if (!tray) return;
  tray.setToolTip(`Dictalia — ${statusLabel(state)}`);
  tray.setContextMenu(buildMenu(actions, state));
}

function destroyTray() {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}

module.exports = { createTray, updateState, destroyTray };
