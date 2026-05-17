const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (partial) => ipcRenderer.invoke('settings:save', partial),
  getDefaultPrompt: () => ipcRenderer.invoke('settings:default-prompt'),

  getHistory: () => ipcRenderer.invoke('history:get'),
  clearHistory: () => ipcRenderer.invoke('history:clear'),

  checkApiKey: () => ipcRenderer.invoke('apikey:check'),

  transcribe: (audioBuffer, mimeType) => ipcRenderer.invoke('transcribe', audioBuffer, mimeType),
  copyText: (text) => ipcRenderer.invoke('clipboard:write', text),

  onToggle: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('hotkey:toggle', handler);
    return () => ipcRenderer.removeListener('hotkey:toggle', handler);
  },

  onHotkeyError: (callback) => {
    const handler = (_event, message) => callback(message);
    ipcRenderer.on('hotkey:error', handler);
    return () => ipcRenderer.removeListener('hotkey:error', handler);
  }
});
