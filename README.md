# Central — Stream Deck PWA para celular velho

Transforma um Android antigo em controlador touch para PC Windows via Wi-Fi (Tailscale).
UI: PWA em GitHub Pages → atalho na home → fullscreen.
Comunicação: WebSocket bidirecional + PIN pairing.
Agente no PC: Python + Spicetify CLI.

---

## Arquitetura

```
┌─────────────────────◄── WebSocket (WSS) ─────────────────────┐
│                                                              │
│  📱 Celular (PWA)                         🖥️ PC Windows      │
│  ────────────────                         ─────────────      │
│  - Vite + Vanilla TS                      - Python 3.11+      │
│  - Service Worker (offline)               - websockets lib    │
│  - Touch gestures (swipe)                 - Spicetify CLI     │
│  - PIN input                              - psutil (monitor)  │
│  - Album art cache                        - Tailscale IP      │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

---

## Funcionalidades (MVP)

| Tela | Ações |
|------|-------|
| **Home (Apps)** | Grid de botões → executa comandos no PC (abrir apps, scripts) |
| **Spotify (swipe ←)** | Capa do álbum, título/artista, play/pause, next/prev, progress bar |

---

## Pré-requisitos

**PC Windows:**
- Python 3.11+
- Tailscale instalado e logado
- Spicetify instalado e configurado (`spicetify.exe` no PATH)
- PowerShell 5.1+ (nativo)

**Celular:**
- Android 8+ (Chrome/Edge/Firefox)
- Tailscale instalado (mesma rede/tailnet)
- Navegador com suporte a PWA + WebSocket

---

## Instalação rápida

### 1. PC — Agente
```bash
# Clona no PC
git clone https://github.com/seu-usuario/central.git
cd central/agent

# Cria venv e instala deps
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt

# Configura (edita se necessário)
copy config.example.yaml config.yaml
# edite config.yaml: tailscale_ip, spicetify_path, allowed_origins

# Roda (mostra PIN no console)
python -m central_agent
```

### 2. Celular — PWA
1. Acesse: `https://seu-usuario.github.io/central/`
2. Menu do navegador → **Instalar app / Adicionar à tela inicial**
3. Abre o app → digita o PIN mostrado no PC → **Conectar**

---

## Desenvolvimento

### Estrutura
```
central/
├── agent/                 # Agente Python no PC
│   ├── central_agent/
│   │   ├── __init__.py
│   │   ├── main.py              # Entry point
│   │   ├── websocket_server.py  # WebSocket + auth
│   │   ├── spotify.py           # Spicetify wrapper
│   │   ├── apps.py              # Launcher de apps
│   │   ├── monitor.py           # CPU/RAM/GPU (psutil)
│   │   └── config.py            # YAML config
│   ├── requirements.txt
│   ├── config.example.yaml
│   └── tests/
│
├── web/                   # PWA (GitHub Pages)
│   ├── index.html
│   ├── manifest.json
│   ├── sw.js                # Service Worker
│   ├── src/
│   │   ├── main.ts          # Entry
│   │   ├── app.ts           # App state + routing
│   │   ├── ws.ts            # WebSocket client + reconnect
│   │   ├── auth.ts          # PIN flow
│   │   ├── screens/
│   │   │   ├── home.ts      # Grid de apps
│   │   │   └── spotify.ts   # Player UI
│   │   ├── components/
│   │   │   ├── button.ts
│   │   │   ├── progress.ts
│   │   │   └── album-art.ts
│   │   ├── gestures.ts      # Swipe detection
│   │   └── styles.css
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── tests/
│
├── .github/
│   └── workflows/
│       └── deploy-pages.yml  # Deploy automático GitHub Pages
│
├── CLAUDE.md              # Instruções para IA
├── README.md              # Este arquivo
└── LICENSE
```

### Comandos (na pasta `web/`)
```bash
npm install          # Instala deps
npm run dev          # Dev server (https://localhost:5173)
npm run build        # Build produção → dist/
npm run preview      # Preview build local
npm run test         # Vitest unit tests
npm run lint         # ESLint + Prettier
```

### Deploy GitHub Pages
- Push na `main` → GitHub Action builda e publica em `gh-pages`
- URL: `https://<user>.github.io/central/`

---

## Protocolo WebSocket

### Mensagens (JSON)
```ts
// Cliente → Servidor
type ClientMsg =
  | { type: 'auth'; pin: string }
  | { type: 'spotify:play' }
  | { type: 'spotify:pause' }
  | { type: 'spotify:next' }
  | { type: 'spotify:prev' }
  | { type: 'spotify:seek'; position: number }  // 0-1
  | { type: 'app:launch'; id: string }
  | { type: 'monitor:subscribe'; intervalMs: number }
  | { type: 'ping' };

// Servidor → Cliente
type ServerMsg =
  | { type: 'auth:ok'; sessionId: string }
  | { type: 'auth:fail'; reason: string }
  | { type: 'spotify:state'; playing: boolean; track: Track; position: number; duration: number }
  | { type: 'spotify:track'; track: Track }        // Mudou música
  | { type: 'apps:list'; apps: AppDef[] }
  | { type: 'monitor:data'; cpu: number; ram: number; gpu?: number }
  | { type: 'error'; message: string }
  | { type: 'pong' };

interface Track {
  id: string;
  name: string;
  artist: string;
  album: string;
  artUrl: string;        // URL da capa (cache no cliente)
  durationMs: number;
}
```

---

## Segurança

- **PIN de 6 dígitos** gerado no startup do agente, expira em 5 min
- **Tailscale** = rede criptografada ponto-a-ponto, sem porta aberta no roteador
- **Origin check** no servidor: só aceita `https://<user>.github.io` + `https://localhost:5173`
- **Rate limit** WebSocket: max 30 msg/s por conexão

---

## Roadmap

- [ ] MVP: Home + Spotify + PIN auth + WebSocket
- [ ] Monitor PC (CPU/RAM/GPU) na Home
- [ ] Gestos: pull-to-refresh, long-press para editar botões
- [ ] Tela de configuração no celular (IP, tema, grid)
- [ ] Plugins: OBS, Discord, Volume, Brightness
- [ ] Backup/restore layout (localStorage + sync PC)

---

## Licença

MIT — use, modifique, compartilhe.