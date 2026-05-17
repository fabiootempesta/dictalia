const Store = require('electron-store');

const DEFAULT_PROMPT = 'O usuário fala português do Brasil de forma informal. Ele é desenvolvedor de software e pode citar termos como Claude Code, Codex, Evolution API, Baileys, WebSocket, .NET, Supabase, Nginx, Docker, Azure Service Bus, Playwright, tenant, cache, dashboard, cloneDeep, LLM, API, endpoint, PR, branch e deploy. Transcreva mantendo termos técnicos corretamente.';

const DEFAULT_SETTINGS = {
  model: 'gpt-4o-mini-transcribe',
  hotkey: 'Alt+Q',
  language: 'pt',
  notificationsEnabled: true,
  contextPrompt: DEFAULT_PROMPT,
  autoStart: false,
  showOverlay: true,
  startMinimized: false,
  closeToTray: true
};

const HISTORY_LIMIT = 20;

let store = null;

function getStore() {
  if (!store) {
    store = new Store({
      name: 'dictalia',
      defaults: { settings: DEFAULT_SETTINGS, history: [] }
    });
  }
  return store;
}

function getSettings() {
  const saved = getStore().get('settings', {});
  return { ...DEFAULT_SETTINGS, ...saved };
}

function saveSettings(partial) {
  const merged = { ...getSettings(), ...partial };
  getStore().set('settings', merged);
  return merged;
}

function getHistory() {
  return getStore().get('history', []);
}

function addToHistory(entry) {
  const next = [entry, ...getHistory()].slice(0, HISTORY_LIMIT);
  getStore().set('history', next);
  return next;
}

function clearHistory() {
  getStore().set('history', []);
}

module.exports = {
  DEFAULT_PROMPT,
  DEFAULT_SETTINGS,
  getStore,
  getSettings,
  saveSettings,
  getHistory,
  addToHistory,
  clearHistory
};
