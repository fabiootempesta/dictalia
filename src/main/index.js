const { app, BrowserWindow } = require('electron');
const path = require('path');
const { registerIpcHandlers } = require('./ipc');
const { getSettings } = require('./store');
const { registerHotkey, unregisterHotkey } = require('./hotkey');

let mainWindow = null;
let hotkeyError = null;

function emitToggle() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('hotkey:toggle');
  }
}

function bindHotkey(accelerator) {
  const ok = registerHotkey(accelerator, emitToggle);
  hotkeyError = ok ? null : `Não foi possível registrar o atalho "${accelerator}". Pode estar em uso por outro programa.`;
  if (!ok) console.error(hotkeyError);
  return ok;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 460,
    height: 660,
    minWidth: 420,
    minHeight: 560,
    backgroundColor: '#0d0e12',
    autoHideMenuBar: true,
    title: 'Dictalia',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.webContents.session.setPermissionRequestHandler((_wc, permission, callback) => {
    const allowed = ['media', 'audioCapture', 'mediaKeySystem'];
    callback(allowed.includes(permission));
  });

  mainWindow.webContents.on('did-finish-load', () => {
    if (hotkeyError) {
      mainWindow.webContents.send('hotkey:error', hotkeyError);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerIpcHandlers({
      getMainWindow: () => mainWindow,
      rebindHotkey: bindHotkey
    });
    createWindow();
    const settings = getSettings();
    bindHotkey(settings.hotkey);
  });

  app.on('will-quit', () => {
    unregisterHotkey();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}
