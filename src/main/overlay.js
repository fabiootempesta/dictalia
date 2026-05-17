const { BrowserWindow, screen } = require('electron');
const path = require('path');

let overlayWindow = null;
let hideTimer = null;

const WIDTH = 260;
const HEIGHT = 72;

function position(win) {
  const display = screen.getPrimaryDisplay();
  const { x, y, width } = display.workArea;
  win.setPosition(x + Math.floor((width - WIDTH) / 2), y + 28);
}

function ensureOverlay() {
  if (overlayWindow && !overlayWindow.isDestroyed()) return overlayWindow;
  overlayWindow = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    show: false,
    hasShadow: false,
    type: process.platform === 'linux' ? 'splash' : undefined,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'overlay-preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWindow.setIgnoreMouseEvents(true, { forward: false });
  overlayWindow.loadFile(path.join(__dirname, '..', 'renderer', 'overlay.html'));
  position(overlayWindow);
  return overlayWindow;
}

function sendState(payload) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (overlayWindow.webContents.isLoading()) {
    overlayWindow.webContents.once('did-finish-load', () => {
      overlayWindow.webContents.send('overlay:state', payload);
    });
  } else {
    overlayWindow.webContents.send('overlay:state', payload);
  }
}

function showOverlay(state, payload = {}) {
  clearTimeout(hideTimer);
  const win = ensureOverlay();
  position(win);
  sendState({ state, ...payload });
  if (!win.isVisible()) win.showInactive();
}

function hideOverlay(delayMs = 0) {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (overlayWindow && !overlayWindow.isDestroyed()) overlayWindow.hide();
  }, delayMs);
}

function destroyOverlay() {
  clearTimeout(hideTimer);
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.destroy();
  }
  overlayWindow = null;
}

module.exports = { showOverlay, hideOverlay, destroyOverlay };
