const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { app } = require('electron');
const OpenAI = require('openai');

let client = null;

function getClient() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY ausente. Defina a variável de ambiente antes de abrir o Dictalia.');
  }
  if (!client) {
    client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return client;
}

function extensionFor(mimeType) {
  const t = (mimeType || '').toLowerCase();
  if (t.includes('webm')) return 'webm';
  if (t.includes('ogg')) return 'ogg';
  if (t.includes('mp4') || t.includes('m4a')) return 'm4a';
  if (t.includes('mpeg') || t.includes('mp3')) return 'mp3';
  if (t.includes('wav')) return 'wav';
  return 'webm';
}

async function writeTempAudio(buffer, mimeType) {
  const ext = extensionFor(mimeType);
  const dir = app.getPath('temp');
  const name = `dictalia-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const full = path.join(dir, name);
  await fs.promises.writeFile(full, Buffer.from(buffer));
  return full;
}

async function transcribeBuffer(buffer, options) {
  const { model, prompt, language, mimeType } = options;

  if (!buffer || buffer.byteLength === 0) {
    throw new Error('Áudio vazio: nada foi gravado.');
  }
  if (buffer.byteLength < 1024) {
    throw new Error('Áudio muito curto. Mantenha o atalho pressionado por pelo menos 1 segundo de fala.');
  }

  const tmpPath = await writeTempAudio(buffer, mimeType);

  try {
    const openai = getClient();
    const payload = {
      file: fs.createReadStream(tmpPath),
      model: model || 'gpt-4o-mini-transcribe',
      response_format: 'text'
    };
    if (prompt) payload.prompt = prompt;
    if (language) payload.language = language;

    const result = await openai.audio.transcriptions.create(payload);
    const text = typeof result === 'string'
      ? result
      : (result && typeof result.text === 'string' ? result.text : '');

    return text.trim();
  } finally {
    fs.promises.unlink(tmpPath).catch(() => {});
  }
}

module.exports = { transcribeBuffer };
