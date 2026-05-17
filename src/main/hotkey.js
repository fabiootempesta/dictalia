const { globalShortcut } = require('electron');

let current = null;

function registerHotkey(accelerator, callback) {
  if (current) {
    try { globalShortcut.unregister(current); } catch {}
    current = null;
  }
  if (!accelerator) return false;
  try {
    const ok = globalShortcut.register(accelerator, callback);
    if (ok) current = accelerator;
    return ok;
  } catch {
    return false;
  }
}

function unregisterHotkey() {
  try { globalShortcut.unregisterAll(); } catch {}
  current = null;
}

module.exports = { registerHotkey, unregisterHotkey };
