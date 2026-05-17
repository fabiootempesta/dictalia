# Dictalia

App desktop pessoal de ditado por voz. Pressione um atalho global, fale, pressione de novo — a transcrição da OpenAI vai direto para o seu clipboard.

- **Plataformas:** Windows e Linux (mesma base de código)
- **Stack:** Electron + Node.js, OpenAI SDK oficial
- **Modelo padrão:** `gpt-4o-mini-transcribe` (alternável para `gpt-4o-transcribe`)
- **Atalho padrão:** `Alt+Q` (toggle, configurável)

---

## Funcionalidades

- Atalho global toggle (apertou grava, apertou de novo transcreve)
- **Ícone na bandeja do sistema** — fechar a janela manda pra tray, app segue rodando em background (igual Discord/WhatsApp/Copilot)
- **Overlay flutuante** durante gravação/transcrição: aparece no topo da tela com bolinha pulsante e timer enquanto grava, troca pra spinner enquanto transcreve, faz um check verde quando copia
- **Auto-start no boot do sistema** (configurável)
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
Depois feche e reabra o PowerShell. **Importante:** se você habilitar auto-start, é obrigatório usar `setx` (a variável tem que estar no ambiente do usuário pra o auto-start do Windows pegar).

### Linux

Apenas para a sessão atual:
```bash
export OPENAI_API_KEY="sk-proj-..."
npm start
```

Permanente — adicione no `~/.profile`:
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

Para forçar startup minimizado (só tray, sem janela):
```bash
npm start -- --hidden
```

---

## Comportamento de janela e tray

- **Fechar (X) na janela principal** → janela some, app continua rodando no tray (se `Fechar para a bandeja` estiver ligado, que é o default)
- **Clicar no ícone do tray** → reabre a janela principal
- **Botão direito no tray** → menu:
  - Abrir Dictalia
  - Iniciar/Parar gravação
  - Configurações...
  - Sair (só esta opção realmente fecha o app)

Para que o `X` realmente feche o app, vá em Configurações e desligue "Fechar para a bandeja".

---

## Auto-start no boot

Aba **Configurações** → marque **"Iniciar com o sistema (em background)"** e salve.

Por baixo:
- **Windows:** usa `app.setLoginItemSettings` (escreve em `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`). Inicia com `--hidden`.
- **Linux:** cria `~/.config/autostart/dictalia.desktop` apontando para o executável + `--hidden`.

Quando o app sobe via auto-start, ele inicia minimizado direto no tray — janela principal só aparece se você clicar no ícone.

---

## Overlay flutuante

Aparece no centro do topo da tela enquanto você grava ou transcreve. Não rouba foco, não aparece na taskbar, fica sempre na frente das outras janelas, e cliques passam através dele.

- 🔴 **Gravando** — bolinha vermelha pulsando + timer
- 🔵 **Transcrevendo** — spinner azul
- ✅ **Copiado** — check verde por 1,6s antes de sumir

Você pode desligar isso em Configurações → "Mostrar overlay flutuante durante gravação".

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

### Ícones
Os ícones são gerados proceduralmente por `scripts/build-icons.js` (PNG puro, sem dependências). Os comandos de build chamam isso automaticamente. Para regenerar manualmente:
```bash
npm run icons
```
Gera `build/tray.png`, `build/tray@2x.png`, `build/icon.png` (512x512) e `build/icon-256.png`.

---

## Como usar

1. Abra o app — o ícone aparece na bandeja (canto inferior direito no Windows).
2. Em qualquer programa, pressione `Alt+Q`. O overlay aparece no topo da tela com `Gravando` + timer.
3. Fale o que quer transcrever.
4. Pressione `Alt+Q` de novo. Overlay troca pra `Transcrevendo` → `Copiado`.
5. O texto está no seu clipboard. Cole com `Ctrl+V`.

**Histórico:** abra a janela (clique no tray) → aba `Histórico` mostra as últimas 20 transcrições — clique para recopiar.

**Trocar o modelo:** aba `Configurações` → `Modelo` → escolha `gpt-4o-transcribe` (mais lento, mais preciso) ou volte para o mini (padrão).

**Trocar o atalho:** aba `Configurações` → `Atalho global`. Formato Electron: `Alt+Q`, `Control+Shift+D`, `Super+Z`, etc. Se o atalho já estiver em uso por outro programa, o save falha e o atalho anterior é restaurado.

---

## Tratamento de erros

| Erro | Onde aparece | Causa |
|---|---|---|
| `OPENAI_API_KEY ausente` | Aba Configurações + tentativa de transcrever | Variável de ambiente não definida quando o app subiu |
| `Permissão de microfone negada` | Estado de erro no botão + overlay laranja | Sistema bloqueou acesso ao microfone |
| `Áudio vazio` | Estado de erro | Recording parou antes de capturar dados |
| `Áudio muito curto` | Estado de erro | Recording < 1 KB (geralmente clique-toggle muito rápido) |
| `Não foi possível registrar o atalho` | Aviso ao abrir + ao trocar nas configs | Outro app já registrou o mesmo atalho |
| Falha na API | Mensagem com erro retornado pela OpenAI | Rate limit, rede, modelo inválido, etc. |

---

## Arquitetura

```
src/
├── main/                  # Node.js — main process
│   ├── index.js           # Bootstrap, janela, tray, single instance, --hidden, login items
│   ├── ipc.js             # Handlers IPC (settings, history, transcribe, clipboard, state, quit, show)
│   ├── store.js           # electron-store (configurações + histórico)
│   ├── transcribe.js      # OpenAI SDK + arquivo temporário
│   ├── hotkey.js          # globalShortcut
│   ├── tray.js            # System tray icon + menu de contexto
│   └── overlay.js         # Janela flutuante (frameless, transparente, alwaysOnTop, não-focável)
├── preload/
│   ├── preload.js         # contextBridge da janela principal → window.api
│   └── overlay-preload.js # contextBridge do overlay → window.overlay
├── renderer/              # Chromium — UI
│   ├── index.html         # Janela principal
│   ├── renderer.js        # MediaRecorder + estado da UI + notifyState pro main
│   ├── styles.css
│   ├── overlay.html       # Overlay flutuante
│   ├── overlay.js         # Estados do overlay + timer
│   └── overlay.css
├── scripts/
│   └── build-icons.js     # Gera PNGs proceduralmente (Node puro, sem deps)
└── build/                 # ícones gerados (PNGs)
```

**Fluxo de gravação:**
1. Atalho global é registrado em `main/hotkey.js` e dispara `mainWindow.webContents.send('hotkey:toggle')`.
2. `renderer/renderer.js` recebe via `window.api.onToggle()` e alterna `MediaRecorder.start()` / `.stop()`.
3. Em cada `setState(...)`, o renderer chama `window.api.notifyState({ state })` — main usa isso para atualizar o tray (tooltip e menu) e o overlay (mostrar/esconder/trocar visual).
4. No `stop`, o renderer monta um `Blob`, converte para `ArrayBuffer` e chama `window.api.transcribe(buffer, mimeType)`.
5. `main/ipc.js` recebe via `ipcMain.handle('transcribe', ...)`, escreve arquivo temporário em `app.getPath('temp')`, chama `openai.audio.transcriptions.create(...)` e apaga o arquivo no `finally`.
6. O texto é copiado para o clipboard, adicionado ao histórico e disparado em uma `Notification` do sistema.

---

## Notas

- O app não faz auto-paste — só copia para o clipboard. Isso é proposital: evita problemas de foco e funciona em qualquer aplicativo.
- O arquivo temporário usa o `temp` dir do SO (`%TEMP%` no Windows, `/tmp` no Linux) e é removido logo após a chamada à API.
- Single instance lock: abrir o app uma segunda vez foca a janela existente em vez de criar nova.
- O renderer roda com `contextIsolation: true` e `nodeIntegration: false`. Toda comunicação passa pelo preload.
- O overlay usa `setIgnoreMouseEvents(true)` + `focusable: false` + `skipTaskbar: true` — não aparece na barra de tarefas, não rouba foco, e cliques atravessam ele.

---

## Licença

MIT.
