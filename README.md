# Zark — Multi-Device Family Card & Box Games Platform

**Zark** brings classic family card and box games to digital life using a **shared optional center screen** (touch table, tablet, laptop, or TV) paired with **personal mobile phones** for secret hands, tiles, roles, and dice cups.

- **Swipe up** on your phone → sends a card/item onto the Community Table.
- **Swipe down** from the Community Table → pulls an item into your private secret hand.
- **Double tap** → flips cards/tiles, rolls dice, or draws.

---

## Quick Start (Local Development)

```bash
pnpm install
pnpm dev
```

- **Web App (Vite Dev + Proxy)**: `http://localhost:5173`
- **API & WebSocket Server**: `http://localhost:3000` (`GET /api/health`)

## Hosting Behind Nginx Proxy Manager (Docker Compose)

1. Copy `.env.example` to `.env` and update `PUBLIC_URL` and `NPM_NETWORK` to match your Nginx Proxy Manager container's Docker network:
   ```bash
   cp .env.example .env
   # Find your NPM network name:
   docker inspect <npm-container-name> --format '{{json .NetworkSettings.Networks}}'
   ```
2. Build and start Zark:
   ```bash
   docker compose up -d --build
   ```
3. In **Nginx Proxy Manager**, create a new **Proxy Host**:
   - **Domain Names**: `zark.yourdomain.com`
   - **Scheme**: `http`
   - **Forward Hostname / IP**: `zark`
   - **Forward Port**: `3000`
   - **Websockets Support**: **ON** *(required for real-time game sync)*
   - **SSL**: Request Let's Encrypt certificate + enable **Force SSL** & **HTTP/2** *(required for PWA install, Wake Lock, and camera QR scanning)*
   - **Advanced Tab** *(recommended so idle game-night connections stay open)*:
     ```nginx
     proxy_read_timeout 86400s;
     proxy_send_timeout 86400s;
     proxy_connect_timeout 60s;
     client_max_body_size 25M;
     ```

### Testing Docker Locally (Without NPM)
```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build
```

---

## Architecture & Milestone Roadmap

- Full concept & roadmap: [`docs/MASTER_PLAN.md`](docs/MASTER_PLAN.md)
- Locked Milestone Specs: [`docs/milestones/`](docs/milestones/)
- Refinement workflow: Before starting each milestone, run `/grill-me Milestone <N>` to resolve all design & UX edge cases into a locked spec before writing code.
