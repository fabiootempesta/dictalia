const { ipcMain, clipboard, Notification } = require('electron');
const {
  DEFAULT_PROMPT,
  getSettings,
  saveSettings,
  getHistory,
  addToHistory,
  clearHistory
} = require('./store');
const { transcribeBuffer } = require('./transcribe');

const VALID_MODELS = new Set(['gpt-4o-mini-transcribe', 'gpt-4o-transcribe']);

function sanitizePartialSettings(partial) {
  const clean = {};
  if (typeof partial !== 'object' || partial === null) return clean;

  if (typeof partial.model === 'string' && VALID_MODELS.has(partial.model)) {
    clean.model = partial.model;
  }
  if (typeof partial.hotkey === 'string' && partial.hotkey.trim()) {
    clean.hotkey = partial.hotkey.trim();
  }
  if (typeof partial.language === 'string') {
    clean.language = partial.language.trim().slice(0, 5);
  }
  if (typeof partial.contextPrompt === 'string') {
    clean.contextPrompt = partial.contextPrompt.slice(0, 4000);
  }
  if (typeof partial.notificationsEnabled === 'boolean') clean.notificationsEnabled = partial.notificationsEnabled;
  if (typeof partial.autoStart === 'boolean') clean.autoStart = partial.autoStart;
  if (typeof partial.showOverlay === 'boolean') clean.showOverlay = partial.showOverlay;
  if (typeof partial.startMinimized === 'boolean') clean.startMinimized = partial.startMinimized;
  if (typeof partial.closeToTray === 'boolean') clean.closeToTray = partial.closeToTray;
  return clean;
}

function notifyCopied(text, enabled) {
  if (!enabled || !Notification.isSupported()) return;
  const preview = text.length > 90 ? text.slice(0, 87) + '...' : text;
  new Notification({
    title: 'Dictalia — transcrição copiada',
    body: preview,
    silent: false
  }).show();
}

function registerIpcHandlers(deps) {
  const { rebindHotkey, onStateUpdate, applyAutoStart, getAutoStartStatus, quitApp, showMainWindow } = deps;

  ipcMain.handle('settings:get', () => {
    const s = getSettings();
    s.autoStart = getAutoStartStatus();
    return s;
  });

  ipcMain.handle('settings:save', async (_event, raw) => {
    const before = getSettings();
    const clean = sanitizePartialSettings(raw);

    if (clean.hotkey && clean.hotkey !== before.hotkey) {
      const ok = rebindHotkey(clean.hotkey);
      if (!ok) {
        rebindHotkey(before.hotkey);
        throw new Error(`Atalho "${clean.hotkey}" não pôde ser registrado. Pode estar em uso por outro programa.`);
      }
    }

    if (typeof clean.autoStart === 'boolean' && clean.autoStart !== before.autoStart) {
      try {
        await applyAutoStart(clean.autoStart);
      } catch (err) {
        throw new Error(`Falha ao ${clean.autoStart ? 'habilitar' : 'desabilitar'} inicialização automática: ${err.message}`);
      }
    }

    const saved = saveSettings(clean);
    saved.autoStart = getAutoStartStatus();
    return saved;
  });

  ipcMain.handle('settings:default-prompt', () => DEFAULT_PROMPT);

  ipcMain.handle('history:get', () => getHistory());
  ipcMain.handle('history:clear', () => { clearHistory(); return []; });

  ipcMain.handle('apikey:check', () => Boolean(process.env.OPENAI_API_KEY));

  ipcMain.handle('clipboard:write', (_event, text) => {
    if (typeof text === 'string' && text) clipboard.writeText(text);
    return true;
  });

  ipcMain.handle('app:quit', () => quitApp());
  ipcMain.handle('app:show', () => showMainWindow());

  ipcMain.on('state:update', (_event, payload) => {
    try { onStateUpdate(payload); } catch (e) { console.error('state:update handler error:', e); }
  });

  ipcMain.handle('transcribe', async (_event, audioBuffer, mimeType) => {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY ausente. Configure a variável de ambiente e reinicie o app.');
    }

    const settings = getSettings();
    const text = await transcribeBuffer(audioBuffer, {
      model: settings.model,
      prompt: settings.contextPrompt,
      language: settings.language,
      mimeType
    });

    if (!text) throw new Error('A API retornou transcrição vazia. Tente gravar novamente.');

    clipboard.writeText(text);
    addToHistory({ text, timestamp: new Date().toISOString(), model: settings.model });
    notifyCopied(text, settings.notificationsEnabled);

    return text;
  });
}

module.exports = { registerIpcHandlers };
