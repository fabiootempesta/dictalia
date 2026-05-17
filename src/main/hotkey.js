const { globalShortcut } = require('electron');

let currentMain = null;
let currentCancel = null;

function registerHotkey(accelerator, callback) {
  if (currentMain) {
    try { globalShortcut.unregister(currentMain); } catch {}
    currentMain = null;
  }
  if (!accelerator) return false;
  try {
    const ok = globalShortcut.register(accelerator, callback);
    if (ok) currentMain = accelerator;
    return ok;
  } catch {
    return false;
  }
}

function registerCancel(accelerator, callback) {
  if (currentCancel) return true;
  const accel = accelerator || 'Escape';
  try {
    const ok = globalShortcut.register(accel, callback);
    if (ok) currentCancel = accel;
    return ok;
  } catch {
    return false;
  }
}

function unregisterCancel() {
  if (currentCancel) {
    try { globalShortcut.unregister(currentCancel); } catch {}
    currentCancel = null;
  }
}

function unregisterHotkey() {
  try { globalShortcut.unregisterAll(); } catch {}
  currentMain = null;
  currentCancel = null;
}

module.exports = { registerHotkey, unregisterHotkey, registerCancel, unregisterCancel };
