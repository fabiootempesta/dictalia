const els = {
  recordBtn: document.getElementById('record-btn'),
  statusPill: document.getElementById('status-pill'),
  statusText: document.querySelector('#status-pill .status-text'),
  hotkeyDisplay: document.getElementById('hotkey-display'),
  message: document.getElementById('message'),
  lastText: document.getElementById('last-text'),

  tabs: document.querySelectorAll('.tab'),
  tabContents: document.querySelectorAll('.tab-content'),

  historyList: document.getElementById('history-list'),
  historyEmpty: document.getElementById('history-empty'),
  historyCount: document.getElementById('history-count'),
  clearHistory: document.getElementById('clear-history'),

  form: document.getElementById('settings-form'),
  model: document.getElementById('setting-model'),
  hotkey: document.getElementById('setting-hotkey'),
  language: document.getElementById('setting-language'),
  notifications: document.getElementById('setting-notifications'),
  overlay: document.getElementById('setting-overlay'),
  autostart: document.getElementById('setting-autostart'),
  closeToTray: document.getElementById('setting-close-to-tray'),
  prompt: document.getElementById('setting-prompt'),
  resetPrompt: document.getElementById('reset-prompt'),
  settingsFeedback: document.getElementById('settings-feedback'),

  apiKeyIndicator: document.getElementById('api-key-indicator'),
  apiKeyText: document.getElementById('api-key-text')
};

const STATUS_LABELS = {
  idle: 'Pronto',
  recording: 'Gravando',
  transcribing: 'Transcrevendo',
  copied: 'Copiado',
  error: 'Erro'
};

const RETURN_TO_IDLE_MS = {
  copied: 2600,
  error: 4500
};

let state = 'idle';
let mediaRecorder = null;
let audioChunks = [];
let mediaStream = null;
let resetTimer = null;
let busyTranscription = false;
let isCancelled = false;

function pickMimeType() {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    'audio/mp4'
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c)) {
      return c;
    }
  }
  return '';
}

function setState(next, payload = {}) {
  state = next;
  els.recordBtn.dataset.state = next;
  els.statusPill.dataset.state = next;
  els.statusText.textContent = STATUS_LABELS[next] || next;

  if (window.api && window.api.notifyState) {
    window.api.notifyState({ state: next, message: payload.message });
  }

  clearTimeout(resetTimer);

  if (payload.lastText) {
    els.lastText.textContent = payload.lastText;
    els.lastText.hidden = false;
  }

  if (payload.message) {
    showMessage(payload.message, payload.tone || 'info');
  } else if (next === 'idle' || next === 'recording' || next === 'transcribing') {
    hideMessage();
  }

  if (RETURN_TO_IDLE_MS[next]) {
    resetTimer = setTimeout(() => {
      if (state === next) setState('idle');
    }, RETURN_TO_IDLE_MS[next]);
  }
}

function showMessage(text, tone = 'info') {
  els.message.textContent = text;
  els.message.dataset.tone = tone;
  els.message.hidden = false;
}

function hideMessage() {
  els.message.hidden = true;
  els.message.textContent = '';
}

async function startRecording() {
  if (state === 'recording' || busyTranscription) return;
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });
  } catch (err) {
    const reason = err && err.name === 'NotAllowedError'
      ? 'Permissão de microfone negada. Libere o acesso ao microfone para o Dictalia.'
      : 'Não foi possível acessar o microfone. Verifique se há um dispositivo disponível.';
    setState('error', { message: reason, tone: 'error' });
    return;
  }

  const mimeType = pickMimeType();
  try {
    mediaRecorder = new MediaRecorder(mediaStream, mimeType ? { mimeType } : undefined);
  } catch (err) {
    stopMediaStream();
    setState('error', { message: 'Navegador não suporta MediaRecorder neste formato.', tone: 'error' });
    return;
  }

  audioChunks = [];
  mediaRecorder.addEventListener('dataavailable', (e) => {
    if (e.data && e.data.size > 0) audioChunks.push(e.data);
  });
  mediaRecorder.addEventListener('stop', () => { handleRecordingStop().catch(() => {}); });

  mediaRecorder.start();
  setState('recording');
}

function stopMediaStream() {
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
}

function stopRecording() {
  if (state !== 'recording' || !mediaRecorder) return;
  try {
    mediaRecorder.stop();
  } catch {
    stopMediaStream();
    setState('idle');
  }
}

async function handleRecordingStop() {
  const mimeType = mediaRecorder ? mediaRecorder.mimeType : 'audio/webm';
  stopMediaStream();

  if (isCancelled) {
    isCancelled = false;
    audioChunks = [];
    setState('idle');
    return;
  }

  const blob = new Blob(audioChunks, { type: mimeType });
  audioChunks = [];

  if (blob.size === 0) {
    setState('error', { message: 'Áudio vazio: nada foi gravado.', tone: 'error' });
    return;
  }

  setState('transcribing');
  busyTranscription = true;
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const text = await window.api.transcribe(arrayBuffer, mimeType);
    setState('copied', { lastText: text, message: 'Texto copiado para o clipboard.', tone: 'success' });
    await refreshHistory();
  } catch (err) {
    const msg = (err && err.message) ? err.message : 'Falha desconhecida na transcrição.';
    setState('error', { message: msg, tone: 'error' });
  } finally {
    busyTranscription = false;
  }
}

function toggle() {
  if (busyTranscription) return;
  if (state === 'recording') {
    stopRecording();
  } else {
    startRecording();
  }
}

function cancelRecording() {
  if (state !== 'recording' || !mediaRecorder) return;
  isCancelled = true;
  try { mediaRecorder.stop(); } catch {
    stopMediaStream();
    audioChunks = [];
    isCancelled = false;
    setState('idle');
  }
}

/* History */

function formatTimestamp(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit',
      hour: '2-digit', minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

async function refreshHistory() {
  const items = await window.api.getHistory();
  els.historyList.innerHTML = '';
  els.historyCount.textContent = `${items.length} transcrição${items.length === 1 ? '' : 'ões'}`;
  els.historyEmpty.hidden = items.length > 0;

  for (const item of items) {
    const li = document.createElement('li');
    li.className = 'history-item';
    li.title = 'Clique para copiar de novo';

    const textEl = document.createElement('div');
    textEl.className = 'history-item-text';
    textEl.textContent = item.text;

    const meta = document.createElement('div');
    meta.className = 'history-item-meta';

    const time = document.createElement('span');
    time.textContent = `${formatTimestamp(item.timestamp)} · ${item.model.replace('gpt-4o-', '')}`;

    const action = document.createElement('span');
    action.className = 'history-item-action';
    action.textContent = 'Copiar';

    meta.append(time, action);
    li.append(textEl, meta);

    li.addEventListener('click', async () => {
      await window.api.copyText(item.text);
      li.classList.add('is-copied');
      action.textContent = 'Copiado ✓';
      setTimeout(() => {
        li.classList.remove('is-copied');
        action.textContent = 'Copiar';
      }, 1500);
    });

    els.historyList.appendChild(li);
  }
}

/* Tabs */

function setActiveTab(tabName) {
  els.tabs.forEach((t) => t.classList.toggle('is-active', t.dataset.tab === tabName));
  els.tabContents.forEach((c) => c.classList.toggle('is-hidden', c.dataset.tab !== tabName));
}

/* Settings */

async function loadSettings() {
  const s = await window.api.getSettings();
  els.model.value = s.model;
  els.hotkey.value = s.hotkey;
  els.language.value = s.language || '';
  els.notifications.checked = !!s.notificationsEnabled;
  els.overlay.checked = !!s.showOverlay;
  els.autostart.checked = !!s.autoStart;
  els.closeToTray.checked = !!s.closeToTray;
  els.prompt.value = s.contextPrompt || '';
  els.hotkeyDisplay.textContent = s.hotkey;
}

function showSettingsFeedback(text, tone) {
  els.settingsFeedback.textContent = text;
  els.settingsFeedback.dataset.tone = tone;
  els.settingsFeedback.hidden = false;
  setTimeout(() => { els.settingsFeedback.hidden = true; }, 3500);
}

async function saveSettings(event) {
  event.preventDefault();
  const partial = {
    model: els.model.value,
    hotkey: els.hotkey.value.trim(),
    language: els.language.value.trim(),
    notificationsEnabled: els.notifications.checked,
    showOverlay: els.overlay.checked,
    autoStart: els.autostart.checked,
    closeToTray: els.closeToTray.checked,
    contextPrompt: els.prompt.value
  };

  try {
    const saved = await window.api.saveSettings(partial);
    els.hotkeyDisplay.textContent = saved.hotkey;
    els.autostart.checked = !!saved.autoStart;
    showSettingsFeedback('Configurações salvas.', 'success');
  } catch (err) {
    const msg = err && err.message ? err.message : 'Falha ao salvar.';
    showSettingsFeedback(msg, 'error');
  }
}

async function resetPromptToDefault() {
  const def = await window.api.getDefaultPrompt();
  els.prompt.value = def;
}

async function clearHistoryAction() {
  await window.api.clearHistory();
  await refreshHistory();
}

/* API key status */

async function refreshApiKeyStatus() {
  const ok = await window.api.checkApiKey();
  if (ok) {
    els.apiKeyIndicator.dataset.state = 'ok';
    els.apiKeyText.textContent = 'OPENAI_API_KEY detectada no ambiente.';
  } else {
    els.apiKeyIndicator.dataset.state = 'missing';
    els.apiKeyText.textContent = 'OPENAI_API_KEY ausente. Defina antes de transcrever.';
  }
}

/* Wire up */

function bindEvents() {
  els.recordBtn.addEventListener('click', toggle);
  els.clearHistory.addEventListener('click', clearHistoryAction);
  els.form.addEventListener('submit', saveSettings);
  els.resetPrompt.addEventListener('click', resetPromptToDefault);

  els.tabs.forEach((tab) => {
    tab.addEventListener('click', () => setActiveTab(tab.dataset.tab));
  });

  window.api.onToggle(() => toggle());
  window.api.onCancel(() => cancelRecording());
  window.api.onHotkeyError((msg) => {
    setState('error', { message: msg, tone: 'error' });
  });
  window.api.onNavigate((target) => {
    if (target === 'settings') setActiveTab('settings');
  });
}

async function init() {
  bindEvents();
  await loadSettings();
  await refreshHistory();
  await refreshApiKeyStatus();
  setState('idle');
}

init().catch((err) => {
  console.error(err);
  setState('error', { message: 'Falha na inicialização: ' + (err && err.message), tone: 'error' });
});
