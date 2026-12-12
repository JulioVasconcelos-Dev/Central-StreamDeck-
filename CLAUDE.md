# Instruções para IA — Central

> **Leia este arquivo e o README.md antes de qualquer tarefa.**

---

## Contexto do Projeto

- **Nome:** Central
- **Objetivo:** PWA no celular (GitHub Pages) ↔ Agente Python no PC (Windows) via WebSocket + Tailscale
- **MVP:** Tela Home (grid apps) + swipe left → Spotify player (Spicetify CLI)
- **Auth:** PIN 6 dígitos exibido no console do agente
- **Rede:** Tailscale (IP estável, criptografado, sem port-forward)

---

## Stack Decidida

| Camada | Tech | Justificativa |
|--------|------|---------------|
| PWA | Vite + Vanilla TypeScript + CSS | Zero runtime, leve para celular fraco, sem build complexo |
| SW | Workbox (via Vite PWA plugin) | Cache offline, update automático |
| WebSocket | `ws` (Python) + WebSocket nativo (JS) | Leve, bidirecional, reconexão manual |
| Agente | Python 3.11 + `websockets` + `psutil` + `pyyaml` | Ecossistema rico, Spicetify CLI nativo |
| Config | YAML (`config.yaml`) | Legível, comentável, tipado via Pydantic |
| Deploy | GitHub Actions → GitHub Pages | Grátis, HTTPS automático, CDN global |
| Testes | Vitest (web) + pytest (agent) | Rápidos, sem browser headless necessário |

---

## Princípios de Código

1. **Celular fraco = performance first**
   - Zero frameworks pesados (React, Vue, Svelte)
   - Vanilla TS + CSS modules / scoped styles
   - Imagens: WebP, lazy-load, cache no SW
   - Bundle < 100KB gzipped (meta)

2. **TypeScript strict mode** — sem `any`, tipos compartilhados via `shared/types.ts` (copiado nos dois lados ou gerado)

3. **WebSocket resiliente**
   - Reconexão exponencial (1s, 2s, 4s, 8s, max 30s)
   - Heartbeat ping/pong (25s)
   - Queue de mensagens offline → flush no reconnect

4. **Segurança por default**
   - Origin validation no servidor
   - PIN rate-limited (5 tentativas / min)
   - Tokens de sessão curtos (24h, renovável)

5. **Testável**
   - Lógica pura separada de I/O (WS, DOM, subprocess)
   - Unit tests para: auth flow, spotify parser, app launcher, gesture detection
   - Integration test: WS roundtrip (mock server)

---

## Convenções

### Nomenclatura
- Arquivos: `kebab-case.ts` (`websocket-client.ts`)
- Classes: `PascalCase` (`WebSocketClient`)
- Funções/variáveis: `camelCase` (`connect`, `reconnectDelay`)
- Tipos/interfaces: `PascalCase` + sufixo (`Track`, `AuthMsg`, `ServerMsg`)
- Constantes: `SCREAMING_SNAKE` (`MAX_RECONNECT_DELAY`)

### Commits (Conventional Commits)
```
feat: add spotify next/prev buttons
fix: handle spicetify not found gracefully
test: add unit tests for gesture detection
chore: update dependencies
docs: update README with PIN flow
```

### Branchs
- `main` → produção (deploy auto)
- `dev` → integração
- `feat/*`, `fix/*`, `chore/*` → PR para `dev`

---

## Estrutura de Pastas (já criada)

```
central/
├── agent/           # Python agent
│   ├── central_agent/
│   ├── tests/
│   ├── requirements.txt
│   └── config.example.yaml
├── web/             # PWA (Vite)
│   ├── src/
│   │   ├── screens/
│   │   ├── components/
│   │   └── ...
│   ├── tests/
│   ├── package.json
│   └── vite.config.ts
├── .github/workflows/
├── README.md
├── CLAUDE.md
└── LICENSE
```

---

## Tarefas Típicas — Como Proceder

### Nova feature (ex: volume control)
1. Cria `shared/types.ts` com novas mensagens WS
2. Implementa no `agent/central_agent/volume.py`
3. Registra no `websocket_server.py` (route handler)
4. Cria componente `volume-slider.ts` no `web/src/components/`
5. Adiciona botão na `home.ts` ou tela dedicada
6. Testes unitários dos dois lados
7. Atualiza `README.md` se mudar protocolo

### Bug no agente
1. Reproduz localmente (`python -m central_agent`)
2. Adiciona teste pytest que falha
3. Corrige
4. Roda `pytest agent/tests/ -v`

### Bug no PWA
1. `npm run dev` no `web/`
2. Abre DevTools → Console + Network (WS frames)
3. Adiciona teste Vitest se for lógica pura
4. Corrige
5. `npm run test && npm run lint`

---

## Comandos Úteis

```bash
# Agent (na pasta agent/)
python -m central_agent              # Roda agente
pytest tests/ -v                     # Testes
python -m central_agent --gen-config # Gera config.yaml padrão

# Web (na pasta web/)
npm run dev           # Dev server HTTPS (precisa cert local)
npm run build         # Build produção → dist/
npm run test          # Vitest
npm run lint          # ESLint + Prettier
npm run typecheck     # tsc --noEmit
```

---

## Checklist Antes de Commit

- [ ] `npm run lint && npm run typecheck && npm run test` (web)
- [ ] `pytest agent/tests/ -v` (agent)
- [ ] `README.md` atualizado se protocolo/API mudou
- [ ] `CHANGELOG.md` (se existir) ou commit message descritivo
- [ ] Sem `console.log` / `print` de debug em produção
- [ ] Bundle size OK (`npm run build` → `dist/` < 100KB gz)

---

## Dicas para Celular Fraco

- `requestAnimationFrame` para animações, não `setInterval`
- `IntersectionObserver` para lazy-load de capas
- `transform: translate3d(0,0,0)` para GPU acceleration
- Evita `box-shadow` / `blur` em elementos animados
- Service Worker: `stale-while-revalidate` para assets, `network-first` para API

---

## Spicetify CLI — Comandos Usados

```bash
spicetify play           # Play/pause toggle
spicetify pause          # Pause
spicetify next           # Próxima
spicetify prev           # Anterior
spicetify status         # JSON: playing, track, position, duration
spicetify seek 50%       # Seek (porcentagem ou ms)
```

> O agente parseia `spicetify status` (JSON) a cada 2s ou via evento se Spicetify suportar.

---

## Tailscale — IPs Úteis

```bash
# No PC, descobre o IP Tailscale
tailscale ip -4
# Ex: 100.64.x.x

# No celular, testa conexão
# Navegador: http://100.64.x.x:8765/health  (health check do agente)
```

---

## Perguntas Frequentes (FAQ Interno)

**Q: Por que não Electron/Tauri no PC?**
A: Agente roda headless, só expõe WS. Python + subprocess é mais leve e nativo para Spicetify/psutil.

**Q: Por que GitHub Pages e não servir do PC?**
A: Celular fraco + bateria viciada → PWA cached offline, CDN global, não depende do PC ligado para carregar UI.

**Q: Como atualizar a PWA no celular?**
A: SW detecta novo `manifest.json` / hash dos assets → prompt "Nova versão disponível" → reload.

**Q: E se o Spicetify não estiver rodando?**
A: Agente tenta `spicetify enable` na inicialização, reporta erro no WS (`spotify:error`), UI mostra "Spotify não detectado".

---

## Contatos / Referências

- Spicetify CLI: https://github.com/spicetify/cli
- Tailscale API: https://tailscale.com/kb/1084/api
- WebSocket MDN: https://developer.mozilla.org/en-US/docs/Web/API/WebSocket
- PWA Checklist: https://web.dev/pwa-checklist/