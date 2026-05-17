# Dictalia

App desktop pessoal de ditado por voz. Pressione um atalho global, fale, pressione de novo — a transcrição da OpenAI vai direto para o seu clipboard.

- **Plataformas:** Windows e Linux (mesma base de código)
- **Stack:** Electron + Node.js, OpenAI SDK oficial
- **Modelo padrão:** `gpt-4o-mini-transcribe` (alternável para `gpt-4o-transcribe`)
- **Atalho padrão:** `Alt+Q` (toggle, configurável)

---

## Funcionalidades

- Atalho global toggle (apertou grava, apertou de novo transcreve)
- Captura de microfone via `MediaRecorder` no renderer; transcrição no main process (a `OPENAI_API_KEY` nunca é exposta ao renderer)
- Prompt de contexto editável (com prompt padrão otimizado para PT-BR + jargão dev)
- Histórico local das últimas 20 transcrições, com clique para recopiar
- Notificação do sistema quando a transcrição é copiada
- Configurações persistidas com `electron-store`
- Arquivo de áudio temporário apagado após cada transcrição
- Estados visuais: `idle`, `recording`, `transcribing`, `copied`, `error`

---

## Pré-requisitos

- Node.js 18+ (testado em 20.x)
- npm
- Chave da OpenAI com acesso aos modelos de transcrição
- **Linux:** sessão X11 (atalhos globais não funcionam de forma confiável no Wayland — limitação do Electron)

---

## Configuração

1. Clone ou copie o projeto.
2. Instale dependências:
   ```bash
   npm install
   ```
3. Defina a variável de ambiente `OPENAI_API_KEY` **antes** de abrir o app.

### Windows (PowerShell)

Apenas para a sessão atual:
```powershell
$env:OPENAI_API_KEY = "sk-proj-..."
npm start
```

Permanente (usuário atual):
```powershell
setx OPENAI_API_KEY "sk-proj-..."
```
Depois feche e reabra o PowerShell para a variável valer.

### Linux

Apenas para a sessão atual:
```bash
export OPENAI_API_KEY="sk-proj-..."
npm start
```

Permanente — adicione no `~/.profile` ou `~/.bashrc`:
```bash
echo 'export OPENAI_API_KEY="sk-proj-..."' >> ~/.profile
```

> O renderer **nunca** recebe a chave. Ela é lida apenas pelo main process (`src/main/transcribe.js`).

---

## Rodando em desenvolvimento

```bash
npm start
# ou com logs detalhados
npm run dev
```

Pressione `Alt+Q` em qualquer janela do sistema — o app começa a gravar mesmo em segundo plano. Pressione de novo para parar e transcrever.

---

## Empacotando

Os binários são gerados em `dist/`.

### Windows (NSIS installer)
```bash
npm run build:win
```
Saída: `dist/Dictalia Setup <versão>.exe`.

### Linux (AppImage + .deb)
```bash
npm run build:linux
```
Saída: `dist/Dictalia-<versão>.AppImage` e `dist/dictalia_<versão>_amd64.deb`.

### Ambos
```bash
npm run build:all
```
> Construir para Windows a partir do Linux requer `wine`. Construir para Linux a partir do Windows requer WSL com as ferramentas de build.

### Ícones (opcional)
Coloque os arquivos em `build/`:
- `build/icon.ico` (Windows, 256x256)
- `build/icon.png` (Linux, 512x512)

Sem ícones, o `electron-builder` usa o ícone padrão.

---

## Como usar

1. Abra o app — a janela fica disponível, mas você não precisa olhar para ela.
2. Estando em qualquer programa, pressione `Alt+Q`. A barra de status do app mostra `Gravando`.
3. Fale o que quer transcrever.
4. Pressione `Alt+Q` de novo. Estado vai para `Transcrevendo` → `Copiado`.
5. O texto está no seu clipboard. Cole com `Ctrl+V`.

**Histórico:** aba `Histórico` mostra as últimas 20 transcrições — clique para recopiar.

**Trocar o modelo:** aba `Configurações` → `Modelo` → escolha `gpt-4o-transcribe` (mais lento, mais preciso) ou volte para o mini (padrão).

**Trocar o atalho:** aba `Configurações` → `Atalho global`. Formato Electron: `Control+Alt+Space`, `Control+Shift+D`, `Super+Z`, etc. Se o atalho já estiver em uso por outro programa, o save falha e o atalho anterior é restaurado.

---

## Tratamento de erros

| Erro | Onde aparece | Causa |
|---|---|---|
| `OPENAI_API_KEY ausente` | Aba Configurações + tentativa de transcrever | Variável de ambiente não definida quando o app subiu |
| `Permissão de microfone negada` | Estado de erro no botão | Sistema bloqueou acesso ao microfone |
| `Áudio vazio` | Estado de erro | Recording parou antes de capturar dados |
| `Áudio muito curto` | Estado de erro | Recording < 1 KB (geralmente clique-toggle muito rápido) |
| `Não foi possível registrar o atalho` | Aviso ao abrir + ao trocar nas configs | Outro app já registrou o mesmo atalho |
| Falha na API | Mensagem com erro retornado pela OpenAI | Rate limit, rede, modelo inválido, etc. |

---

## Arquitetura

```
src/
├── main/                  # Node.js — main process
│   ├── index.js           # Bootstrap, janela, single instance lock
│   ├── ipc.js             # Handlers IPC (settings, history, transcribe, clipboard)
│   ├── store.js           # electron-store (configurações + histórico)
│   ├── transcribe.js      # OpenAI SDK + arquivo temporário
│   └── hotkey.js          # globalShortcut
├── preload/
│   └── preload.js         # contextBridge — superfície segura para o renderer
└── renderer/              # Chromium — UI
    ├── index.html
    ├── renderer.js        # MediaRecorder + estado da UI
    └── styles.css
```

**Fluxo de gravação:**
1. Atalho global é registrado em `main/hotkey.js` e dispara `mainWindow.webContents.send('hotkey:toggle')`.
2. `renderer/renderer.js` recebe via `window.api.onToggle()` e alterna `MediaRecorder.start()` / `.stop()`.
3. No `stop`, o renderer monta um `Blob`, converte para `ArrayBuffer` e chama `window.api.transcribe(buffer, mimeType)`.
4. `main/ipc.js` recebe via `ipcMain.handle('transcribe', ...)`, escreve arquivo temporário em `app.getPath('temp')`, chama `openai.audio.transcriptions.create(...)` e apaga o arquivo no `finally`.
5. O texto é copiado para o clipboard, adicionado ao histórico e disparado em uma `Notification` do sistema.

---

## Notas

- O app não faz auto-paste — só copia para o clipboard. Isso é proposital: evita problemas de foco e funciona em qualquer aplicativo.
- O arquivo temporário usa o `temp` dir do SO (`%TEMP%` no Windows, `/tmp` no Linux) e é removido logo após a chamada à API.
- Single instance lock: abrir o app uma segunda vez foca a janela existente em vez de criar nova.
- O renderer roda com `contextIsolation: true` e `nodeIntegration: false`. Toda comunicação passa pelo preload.

---

## Licença

MIT.
