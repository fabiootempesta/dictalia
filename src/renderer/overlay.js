const overlayEl = document.getElementById('overlay');
const titleEl = document.getElementById('overlay-title');
const subtitleEl = document.getElementById('overlay-subtitle');

const TITLES = {
  recording: 'Gravando',
  transcribing: 'Transcrevendo',
  copied: 'Copiado',
  error: 'Erro',
  idle: 'Pronto'
};

let recordingStart = 0;
let timerInterval = null;

function formatDuration(ms) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

function startTimer() {
  recordingStart = Date.now();
  subtitleEl.textContent = 'ESC cancela · 0:00';
  timerInterval = setInterval(() => {
    subtitleEl.textContent = 'ESC cancela · ' + formatDuration(Date.now() - recordingStart);
  }, 250);
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function applyState({ state, subtitle, message }) {
  overlayEl.dataset.state = state;
  titleEl.textContent = TITLES[state] || state;

  if (state === 'recording') {
    startTimer();
  } else {
    stopTimer();
  }

  if (state === 'transcribing') {
    subtitleEl.textContent = subtitle || 'Enviando para a OpenAI...';
  } else if (state === 'copied') {
    subtitleEl.textContent = message || 'Texto colado no clipboard';
  } else if (state === 'error') {
    subtitleEl.textContent = message || 'Falha na transcrição';
  } else if (state === 'idle') {
    subtitleEl.textContent = '';
  }
}

window.overlay.onState((payload) => {
  applyState(payload);
});
