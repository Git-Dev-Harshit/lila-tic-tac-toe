# LILA Tic-Tac-Toe — Setup & Deployment Guide

Real-time multiplayer Tic-Tac-Toe built with **React + TypeScript** (frontend) and **Nakama** game server (backend).

---

## Architecture Overview

```
Browser (React + Vite)
    │
    ├── REST/RPC  ──► Nakama :7349  ──► PostgreSQL :5432
    └── WebSocket ──► Nakama :7349
```

| Layer    | Tech                              |
|----------|-----------------------------------|
| Frontend | React 19, TypeScript, Vite        |
| Backend  | Nakama 3.22 (TypeScript modules)  |
| Database | PostgreSQL 14                     |
| Hosting  | AWS EC2 t2/t3.micro + Vercel/Netlify |

**Server-authoritative:** All game logic (move validation, win detection, timers, leaderboard) runs in Nakama. The client only renders state and sends moves.

---

## Local Development

### Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)

### 1 — Start the Nakama backend

```bash
cd nakama
docker compose up -d
```

Wait ~15 seconds for Nakama to migrate the database and start.

- **Client API:** `http://localhost:7349`
- **Console UI:** `http://localhost:7351` (admin / password)

### 2 — Start the frontend

```bash
cd frontend
cp .env.example .env        # defaults work for local dev
npm install
npm run dev
```

Open `http://localhost:5173` in **two browser tabs** to test multiplayer locally.

### Stopping

```bash
cd nakama
docker compose down          # stop containers, keep data
docker compose down -v       # stop + wipe database
```

---

## How to Test Multiplayer

1. Open `http://localhost:5173` in **two browser tabs** (or two different browsers)
2. Enter different names in each tab → click **Play Now**
3. In Tab 1: click **Quick Match** → note the match code shown in game
4. In Tab 2: click **Quick Match** (auto-pairs) — OR paste the code in "Join"
5. Both tabs join the same match; X moves first
6. Each player has **30 seconds** per move; timeout = forfeit
7. After the game, check **Rankings** for the leaderboard

---

## Project Structure

```
lila-tic-tac-toe/
├── frontend/
│   ├── src/
│   │   ├── App.tsx                   # Screen router
│   │   ├── index.css                 # All styles
│   │   ├── hooks/
│   │   │   ├── useNakama.ts          # Auth & client
│   │   │   └── useGameSocket.ts      # Real-time match
│   │   └── pages/
│   │       ├── LoginPage.tsx
│   │       ├── LobbyPage.tsx
│   │       ├── GamePage.tsx
│   │       └── LeaderboardPage.tsx
│   ├── .env.example
│   └── package.json
└── nakama/
    ├── docker-compose.yaml
    ├── package.json                  # TypeScript check tooling
    ├── tsconfig.json
    └── modules/
        ├── main.ts                   # All game logic + RPCs
        └── runtime.d.ts              # Nakama type declarations
```

---

## AWS EC2 Free Tier Deployment

### Step 1 — Launch EC2 Instance

1. Go to **AWS Console → EC2 → Launch Instance**
2. **AMI:** Ubuntu 22.04 LTS (64-bit x86)
3. **Instance type:** `t2.micro` (free tier) or `t3.micro`
4. **Key pair:** Create or select an existing key pair (save the `.pem` file)
5. **Security Group — add inbound rules:**

| Port  | Protocol | Source    | Purpose              |
|-------|----------|-----------|----------------------|
| 22    | TCP      | Your IP   | SSH                  |
| 7349  | TCP      | 0.0.0.0/0 | Nakama client API    |
| 7350  | TCP      | 0.0.0.0/0 | Nakama gRPC          |
| 7351  | TCP      | Your IP   | Nakama console (admin only) |

6. **Storage:** 20 GB gp3 (free tier allows up to 30 GB)
7. Click **Launch Instance** and note the **Public IPv4 address**
8. (Optional) Assign an **Elastic IP** for a stable address

### Step 2 — Install Docker on EC2

```bash
# SSH into your instance
ssh -i your-key.pem ubuntu@<EC2_PUBLIC_IP>

# Install Docker
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | \
  sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# Allow running Docker without sudo
sudo usermod -aG docker ubuntu
newgrp docker

# Verify
docker --version
docker compose version
```

### Step 3 — Deploy Nakama

```bash
# Clone your repo (or copy files via scp)
git clone https://github.com/YOUR_USERNAME/lila-tic-tac-toe.git
cd lila-tic-tac-toe/nakama

# Create environment file with secure values
cat > .env << 'EOF'
POSTGRES_PASSWORD=change_this_strong_password
SERVER_KEY=change_this_server_key
CONSOLE_USERNAME=admin
CONSOLE_PASSWORD=change_this_console_password
LOG_LEVEL=INFO
EOF

chmod 600 .env

# Start Nakama (runs in background)
docker compose up -d

# Check logs
docker compose logs -f nakama
```

Wait for the log line: `Startup done`

**Verify Nakama is running:**
```bash
curl http://localhost:7349/healthcheck
# Expected: {"status":"ok"}
```

### Step 4 — Keep Nakama Running (systemd)

Create a systemd service so Nakama restarts on reboot:

```bash
sudo tee /etc/systemd/system/nakama.service << EOF
[Unit]
Description=Nakama Game Server
After=docker.service
Requires=docker.service

[Service]
WorkingDirectory=/home/ubuntu/lila-tic-tac-toe/nakama
ExecStart=/usr/bin/docker compose up
ExecStop=/usr/bin/docker compose down
Restart=always
RestartSec=10
User=ubuntu

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable nakama
sudo systemctl start nakama
```

### Step 5 — Deploy Frontend

**Option A — Vercel (recommended, free)**

```bash
# On your LOCAL machine (not EC2)
cd frontend

# Create production .env
cat > .env.production << EOF
VITE_NAKAMA_HOST=<EC2_PUBLIC_IP>
VITE_NAKAMA_PORT=7349
VITE_NAKAMA_USE_SSL=false
VITE_NAKAMA_SERVER_KEY=change_this_server_key
EOF

# Build
npm run build

# Deploy to Vercel
npm install -g vercel
vercel --prod
```

During `vercel --prod`, add these **Environment Variables** in the Vercel dashboard:
- `VITE_NAKAMA_HOST` = your EC2 public IP
- `VITE_NAKAMA_PORT` = `7349`
- `VITE_NAKAMA_USE_SSL` = `false`
- `VITE_NAKAMA_SERVER_KEY` = your server key

**Option B — Netlify**

```bash
npm run build
npx netlify-cli deploy --prod --dir=dist
```

Set the same environment variables in the Netlify dashboard.

**Option C — Serve from EC2 (nginx)**

```bash
# On EC2: install nginx
sudo apt-get install -y nginx

# Build frontend locally, copy dist/ to EC2
scp -i your-key.pem -r dist/ ubuntu@<EC2_IP>:/var/www/html/

# Nginx config
sudo tee /etc/nginx/sites-available/lila << 'EOF'
server {
    listen 80;
    root /var/www/html;
    index index.html;
    location / { try_files $uri $uri/ /index.html; }
}
EOF

sudo ln -s /etc/nginx/sites-available/lila /etc/nginx/sites-enabled/
sudo rm /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

---

## Environment Variables Reference

### Frontend (`frontend/.env`)

| Variable               | Default      | Description                          |
|------------------------|--------------|--------------------------------------|
| `VITE_NAKAMA_HOST`     | `localhost`  | Nakama server hostname or IP         |
| `VITE_NAKAMA_PORT`     | `7349`       | Nakama client API port               |
| `VITE_NAKAMA_USE_SSL`  | `false`      | Set `true` if behind HTTPS           |
| `VITE_NAKAMA_SERVER_KEY` | `defaultkey` | Must match docker-compose SERVER_KEY |

### Nakama (`nakama/.env`)

| Variable             | Default    | Description                          |
|----------------------|------------|--------------------------------------|
| `POSTGRES_PASSWORD`  | `localdb`  | PostgreSQL password                  |
| `SERVER_KEY`         | `defaultkey` | Client authentication key          |
| `CONSOLE_USERNAME`   | `admin`    | Nakama console login                 |
| `CONSOLE_PASSWORD`   | `password` | Nakama console password              |
| `LOG_LEVEL`          | `INFO`     | `DEBUG` / `INFO` / `WARN` / `ERROR`  |

---

## API / Server Configuration

### RPC Functions (callable from client)

| RPC Name         | Input | Output                        | Description                     |
|------------------|-------|-------------------------------|---------------------------------|
| `find_match`     | `{}` | `{ matchId }`                 | Auto-matchmaking                |
| `create_room`    | `{}` | `{ matchId }`                 | Create private room             |
| `get_leaderboard`| `{}` | `{ records[] }`               | Top 10 global rankings          |
| `get_my_stats`   | `{}` | `{ wins, losses, draws, streak, maxStreak }` | Current player stats |

### WebSocket OpCodes

| OpCode | Direction       | Payload                          |
|--------|-----------------|----------------------------------|
| `0`    | Client → Server | `{ type: "move", position: "0-8" }` |
| `1`    | Server → Client | Full game state (board, marks, turn, etc.) |
| `2`    | Server → Client | `{ type: "error", message }` |

### Game State Payload (opCode 1)

```json
{
  "board": ["", "X", "", "O", "", "", "", "", ""],
  "marks": { "userId1": "X", "userId2": "O" },
  "playerNames": { "userId1": "Alice", "userId2": "Bob" },
  "playerCount": 2,
  "turn": "userId1",
  "winner": null,
  "gameOver": false,
  "timerActive": true,
  "secondsRemaining": 24
}
```

---

## Design Decisions

| Decision | Rationale |
|---|---|
| **Server-authoritative** | All moves validated server-side; clients cannot cheat |
| **Device auth** | No password friction; stable identity via localStorage UUID |
| **Tick-based timer** | Server tracks `turnStartTick`; sends actual remaining seconds (not stale max) |
| **Storage for stats** | Per-player W/L/D/streak stored in Nakama storage; leaderboard tracks wins |
| **RPC matchmaking** | Simple `find_match` RPC finds a 1-player match or creates new; no race-condition guarantees but sufficient for a prototype |
| **Single `main.ts`** | All server logic co-located for readability; can be split into modules as complexity grows |

---

## Troubleshooting

**Nakama won't start:**
```bash
docker compose logs postgres   # check DB is healthy
docker compose logs nakama     # look for startup errors
docker compose restart nakama  # retry after DB is ready
```

**Frontend can't connect:**
- Check EC2 Security Group has port 7349 open
- Verify `VITE_NAKAMA_HOST` points to the correct IP
- Test: `curl http://<EC2_IP>:7349/healthcheck`

**Game state not updating:**
- WebSocket may be blocked; check browser console for WS errors
- Ensure the server key in `.env` matches `VITE_NAKAMA_SERVER_KEY`

**Leaderboard empty:**
- Stats are only written after a completed game (win/loss/draw)
- Play at least one full game to see entries
