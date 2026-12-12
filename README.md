# Codewith

A coding platform. Write code in the browser, run it on sample tests, and submit it on hidden tests.

## Features

- Problem list with search and filters
- Code editor (JavaScript, Java, C++) with auto-save
- Run on sample tests, Submit on hidden tests
- Submission history, profile stats, AI doubt solver
- Admin panel for problems and editorial videos

## Tech Stack

- **Frontend:** React, Vite, Redux Toolkit, Tailwind CSS, daisyUI, Monaco Editor
- **Backend:** Node.js, Express, MongoDB, Redis, BullMQ
- **Services:** Judge0 (code execution), Gemini (AI), Cloudinary (media)
- **DevOps:** Docker, Docker Compose, nginx

## Architecture

```
Browser ──► Express API ──► MongoDB ◄──────────┐
                │                              │
                ├──► Redis (queue, locks,      │
                │    rate limits, code cache)  │
                │       │                      │
                │       ▼                      │
                │    Worker ──► Judge0 ────────┘ (saves result)
                │
                └──► Judge0 (Run only)
```

The API and the worker are separate processes. They never call each other directly: the API puts a job in the Redis queue and the worker picks it up. So the worker can be scaled on its own.

**Submit flow:** API saves a `pending` submission → adds a job to the queue → replies instantly → the worker runs the code on Judge0 and saves the result → the browser polls for the status.

## Key Decisions

- **Async submit (BullMQ queue):** judging takes time, so the API doesn't wait. It gives us retries (3 attempts, 2s/4s backoff) and recovers jobs if the worker crashes.
- **Separate worker process:** `src/index.js` runs the API, `src/worker.js` runs only the queue worker. Same Docker image, different start command, so more workers can be added without adding more API servers.
- **Redis lock per user + problem:** stops duplicate submissions from double clicks (`SET NX EX 120`).
- **Rate limiting:** token bucket on `/run` and `/submit` (allows small bursts), sliding window on `/login` (stops brute force). Written as Lua scripts so they are atomic.
- **Auth:** JWT in an httpOnly cookie. On logout, the token is blocklisted in Redis until it expires.
- **CORS allowlist:** only known frontend origins can call the API with cookies. Extra origins come from `CLIENT_URL` / `FRONTEND_URL`.
- **Code auto-save in Redis:** fast and temporary, keeps frequent writes off MongoDB.

## Run with Docker (recommended)
Needs only Docker Desktop. MongoDB and Redis run as local containers, so no cloud database is needed.

```bash
# from the project root
docker compose up -d --build
```

| Service    | What it runs                        | URL / port              |
|------------|-------------------------------------|-------------------------|
| `frontend` | React build served by nginx         | http://localhost:8080   |
| `backend`  | Express API (`node src/index.js`)   | http://localhost:4000   |
| `worker`   | BullMQ worker (`node src/worker.js`)| no port                 |
| `mongo`    | MongoDB 7, data in a volume         | internal only           |
| `redis`    | Redis 7 with AOF, data in a volume  | internal only           |

- `backend` and `worker` start only after `mongo` and `redis` pass their healthchecks.
- MongoDB and Redis are not exposed to the host. The backend reaches them by service name (`mongo:27017`, `redis:6379`) on the Compose network.
- Secrets (Judge0, Gemini, Cloudinary, JWT) come from `backend/.env`. Compose overrides only the database and Redis settings to point at the local containers.

Useful commands:

```bash
docker compose ps                      # status of all containers
docker compose logs -f worker          # live worker logs
docker compose up -d --scale worker=3  # run 3 workers
docker compose down                    # stop (data stays in volumes)
```

## Run without Docker

```bash
# Backend (http://localhost:4000), runs the API and the worker in one process
cd backend
npm install
npm run dev

# Frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

Set `RUN_WORKER=false` to start the API without the worker, then run `node src/worker.js` separately.

## Environment

Create `backend/.env` with:

```
PORT, DB_CONNECT_STRING, JWT_KEY,
REDIS_HOST, REDIS_PORT, REDIS_USERNAME, REDIS_PASS,
JUDGE0_KEY, GEMINI_KEY, GOOGLE_CLIENT_ID,
CLOUDINARY_* keys, EMAIL_USER, EMAIL_PASS,
CLIENT_URL, FRONTEND_URL
```

`RUN_WORKER` (optional): set to `false` to stop the API process from also running the worker.
