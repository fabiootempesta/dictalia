const { app, BrowserWindow, nativeImage } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { registerIpcHandlers } = require('./ipc');
const { getSettings } = require('./store');
const { registerHotkey, unregisterHotkey, registerCancel, unregisterCancel } = require('./hotkey');
const { createTray, updateState: updateTrayState, destroyTray } = require('./tray');
const { showOverlay, hideOverlay, destroyOverlay } = require('./overlay');

let mainWindow = null;
let hotkeyError = null;
let isQuitting = false;
let appIcon = null;

const STARTED_HIDDEN =
  process.argv.includes('--hidden') ||
  process.argv.includes('--autostart') ||
  (app.getLoginItemSettings && app.getLoginItemSettings().wasOpenedAsHidden);

function getAppIcon() {
  if (appIcon) return appIcon;
  const p = path.join(__dirname, '..', '..', 'build', 'icon.png');
  appIcon = nativeImage.createFromPath(p);
  return appIcon;
}

function emitToggle() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (!mainWindow.webContents.isLoading()) {
      mainWindow.webContents.send('hotkey:toggle');
    }
  }
}

function emitCancel() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (!mainWindow.webContents.isLoading()) {
      mainWindow.webContents.send('hotkey:cancel');
    }
  }
}

function bindHotkey(accelerator) {
  const ok = registerHotkey(accelerator, emitToggle);
  hotkeyError = ok ? null : `Não foi possível registrar o atalho "${accelerator}". Pode estar em uso por outro programa.`;
  if (!ok) console.error(hotkeyError);
  return ok;
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 460,
    height: 660,
    minWidth: 420,
    minHeight: 560,
    backgroundColor: '#0d0e12',
    autoHideMenuBar: true,
    title: 'Dictalia',
    icon: getAppIcon(),
    show: false,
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
    if (hotkeyError) mainWindow.webContents.send('hotkey:error', hotkeyError);
    if (!STARTED_HIDDEN) mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    const s = getSettings();
    if (!isQuitting && s.closeToTray) {
      event.preventDefault();
      mainWindow.hide();
      return;
    }
    if (!isQuitting) {
      isQuitting = true;
      destroyOverlay();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    mainWindow.once('ready-to-show', () => mainWindow.show());
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function quitApp() {
  isQuitting = true;
  app.quit();
}

const trayActions = {
  onShow: showMainWindow,
  onToggleRecord: emitToggle,
  onOpenSettings: () => {
    showMainWindow();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('navigate:settings');
    }
  },
  onQuit: quitApp
};

function handleStateUpdate(payload) {
  if (!payload) return;
  const state = payload.state;
  updateTrayState(trayActions, state);

  if (state === 'recording') {
    registerCancel('Escape', emitCancel);
  } else {
    unregisterCancel();
  }

  const settings = getSettings();
  if (!settings.showOverlay) {
    hideOverlay();
    return;
  }

  if (state === 'recording') {
    showOverlay('recording');
  } else if (state === 'transcribing') {
    showOverlay('transcribing', { subtitle: 'Enviando para a OpenAI...' });
  } else if (state === 'copied') {
    showOverlay('copied', { message: 'Texto no clipboard' });
    hideOverlay(1600);
  } else if (state === 'error') {
    showOverlay('error', { message: payload.message || 'Falha' });
    hideOverlay(3200);
  } else if (state === 'idle') {
    hideOverlay(0);
  }
}

async function applyAutoStart(enabled) {
  if (process.platform === 'win32' || process.platform === 'darwin') {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      openAsHidden: enabled,
      args: enabled ? ['--hidden'] : []
    });
    return true;
  }
  if (process.platform === 'linux') {
    const autostartDir = path.join(os.homedir(), '.config', 'autostart');
    const desktopFile = path.join(autostartDir, 'dictalia.desktop');
    if (enabled) {
      const exec = process.env.APPIMAGE || process.execPath;
      const content =
`[Desktop Entry]
Type=Application
Name=Dictalia
Comment=Ditado por voz com OpenAI
Exec="${exec}" --hidden
Icon=dictalia
Terminal=false
Categories=Utility;AudioVideo;
X-GNOME-Autostart-enabled=true
NoDisplay=false
`;
      await fs.promises.mkdir(autostartDir, { recursive: true });
      await fs.promises.writeFile(desktopFile, content, 'utf8');
    } else {
      await fs.promises.unlink(desktopFile).catch(() => {});
    }
    return true;
  }
  return false;
}

function getAutoStartStatus() {
  if (process.platform === 'linux') {
    const desktopFile = path.join(os.homedir(), '.config', 'autostart', 'dictalia.desktop');
    return fs.existsSync(desktopFile);
  }
  if (app.getLoginItemSettings) {
    return app.getLoginItemSettings().openAtLogin;
  }
  return false;
}

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => showMainWindow());

  if (process.platform === 'win32') {
    app.setAppUserModelId('com.fabiotempesta.dictalia');
  }

  app.whenReady().then(() => {
    registerIpcHandlers({
      getMainWindow: () => mainWindow,
      rebindHotkey: bindHotkey,
      onStateUpdate: handleStateUpdate,
      applyAutoStart,
      getAutoStartStatus,
      quitApp,
      showMainWindow
    });

    createMainWindow();
    createTray(trayActions);

    const settings = getSettings();
    bindHotkey(settings.hotkey);

    if (settings.autoStart) {
      applyAutoStart(true).catch((e) => console.error('autoStart sync falhou:', e));
    }
  });

  app.on('before-quit', () => { isQuitting = true; });
  app.on('will-quit', () => {
    unregisterHotkey();
    destroyOverlay();
    destroyTray();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('activate', () => {
    if (!mainWindow || mainWindow.isDestroyed()) createMainWindow();
    else showMainWindow();
  });
}
