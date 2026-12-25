# CodeLens — AI Code Review Assistant

A standalone full-stack web app that reviews Python code. Submit a `.py` file or paste a snippet and get back a scored report that combines deterministic static analysis (Pylint, Bandit, Radon) with an AI reviewer, generated documentation, a persistent review history, and Markdown / HTML / PDF exports.

The UI is branded **CodeLens**; the API service is named **AI Code Review Assistant**.

---

## Features

- **Email + password auth** — JWT access tokens, bcrypt password hashes, per-user data isolation, profile and password management.
- **Two ways to submit code** — upload a `.py` file (up to 200 KB) or paste a snippet. Submitted code is parsed and analyzed, never executed.
- **Static analysis in an isolated subprocess** — Pylint (quality), Bandit (security), Radon (maintainability index + cyclomatic complexity) and AST metrics run with a 30-second timeout. A failing tool produces a partial report with a warning instead of a failed request.
- **Deterministic scoring** — every review gets a 0–100 overall score plus quality, security, maintainability and complexity component scores and an A–F grade. AI output never changes the numbers.
- **AI review** — works out of the box with a local mock reviewer (no API key needed), or connect any OpenAI-compatible chat-completions provider through environment variables. AI findings include severity, category, line range, explanation, suggested fix and confidence.
- **Documentation generator** — AST-based outline of the module, classes, methods and functions, plus a README-style Markdown outline you can copy or download.
- **Dashboard** — average scores, component breakdown, score trend, high-risk finding count and recent reviews, with Chart.js visualizations.
- **Review history** — full-text search over project and file names, project filter, score range filter, four sort orders, pagination, and delete.
- **Exports** — download any report as Markdown, sanitized HTML or PDF, generated server-side.
- **Review detail workspace** — score ring, overview charts, AI review tab, filterable static findings with jump-to-line source viewer, and documentation tab.

---

## Tech stack

| Layer | Tools |
| --- | --- |
| Backend | FastAPI, Uvicorn, SQLAlchemy 2 (typed models), Alembic, Pydantic v2, PyJWT, bcrypt |
| Analysis | Pylint, Bandit, Radon, Python `ast` (run in an isolated subprocess) |
| AI | OpenAI Python SDK pointed at any OpenAI-compatible endpoint; JSON mode with retry and Pydantic validation; deterministic mock mode |
| Exports & docs | Markdown, ReportLab (PDF), `html.escape` sanitization |
| Database | SQLite (local development) or PostgreSQL (production) |
| Frontend | React 18, Vite 6, React Router 6, Axios, Tailwind CSS 3, Chart.js + react-chartjs-2, lucide-react |
| Tests | pytest + FastAPI `TestClient` (backend); Vitest + Testing Library (frontend) |

---

## Repository structure

```text
ai-code-review-assistant/
├── backend/
│   ├── alembic.ini                 # Alembic config (uses DATABASE_URL from app settings)
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/0001_initial.py
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS, /health, routers under /api
│   │   ├── database.py             # Engine, SessionLocal, Base, get_db
│   │   ├── schemas.py              # API + AI response schemas
│   │   ├── core/
│   │   │   ├── config.py           # Pydantic settings (.env)
│   │   │   └── security.py         # bcrypt hashing + JWT create/decode
│   │   ├── models/                 # User, Project, Review
│   │   ├── api/                    # auth, users, reviews, projects, dashboard, deps
│   │   └── services/
│   │       ├── analyzers/
│   │       │   ├── worker.py       # Subprocess entry point: Pylint + Bandit + Radon + AST
│   │       │   ├── static_analysis.py  # Timeout handling, finding mapping, metrics
│   │       │   └── scoring.py      # Deterministic scoring formula
│   │       ├── ai.py               # Mock reviewer + OpenAI-compatible reviewer
│   │       ├── documentation.py    # AST documentation + README outline
│   │       ├── exports.py          # Markdown, HTML, PDF report builders
│   │       └── review_service.py   # Review pipeline, queries, dashboard, projects
│   ├── tests/                      # pytest suite (auth, analysis, reviews, exports, limits)
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── index.html
│   ├── vite.config.js              # Dev proxy /api + /health → 127.0.0.1:8000
│   ├── tailwind.config.js
│   ├── vercel.json                 # SPA rewrite for Vercel
│   ├── public/_redirects           # SPA rewrite for Netlify
│   ├── .env.example
│   └── src/
│       ├── App.jsx                 # Routes + auth guards
│       ├── api/client.js           # Axios instance, auth interceptor, export download
│       ├── context/AuthContext.jsx
│       ├── components/             # Layout, charts, score ring, code viewer, findings…
│       ├── pages/                  # Login, Register, Dashboard, NewReview, ReviewDetail, History, Profile
│       └── utils/                  # Formatting, score styling, helpers
├── .gitignore
└── README.md
```

---

## Quick start (local)

**Prerequisites:** Python 3.12+ (developed on 3.12.10), Node.js 20+ (developed on 24.14.1) and npm.

### 1. Backend

Run these commands from the `backend/` directory. Running from there matters: the app loads `backend/.env` and the default SQLite file `backend/code_review.db` relative to the working directory.

```powershell
cd backend
python -m venv .venv

# Windows PowerShell
.\.venv\Scripts\Activate.ps1
# macOS / Linux
# source .venv/bin/activate

pip install -r requirements.txt
copy .env.example .env      # macOS / Linux: cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

- API root: <http://localhost:8000>
- Interactive docs: <http://localhost:8000/docs>
- Health check: <http://localhost:8000/health>

On startup the app creates any missing tables (`Base.metadata.create_all`). For local development that is all you need. For production, use Alembic migrations (see [Database & migrations](#database--migrations)).

> Before deploying, generate a strong JWT secret:
> `python -c "import secrets; print(secrets.token_urlsafe(48))"` and put it in `JWT_SECRET`.

### 2. Frontend

In a second terminal, from the `frontend/` directory:

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. The Vite dev server proxies `/api` and `/health` to `http://127.0.0.1:8000`, so the default configuration works without any `.env` file.

On Windows, if PowerShell blocks `npm.ps1` because of the execution policy, call `npm.cmd` instead (for example `npm.cmd run dev`).

To point the frontend at a different backend, create `frontend/.env`:

```env
VITE_API_URL=http://localhost:8000/api
```

`VITE_API_URL` must include the `/api` suffix and is baked into the bundle at build time — restart/redeploy after changing it.

### 3. Try it out

1. Register an account at `/register`.
2. Go to **New review**, paste the sample code (the "Try sample code" button) or upload a `.py` file, and optionally give a project name.
3. Explore the report tabs: **Overview**, **AI review**, **Static findings**, **Source code**, **Documentation**.
4. Download the report as Markdown, HTML or PDF from the review header.
5. Check **Dashboard** and **History** after a few reviews.

---

## Configuration

All backend settings are read from environment variables or `backend/.env` (see `backend/.env.example`).

| Variable | Default | Description |
| --- | --- | --- |
| `APP_NAME` | `AI Code Review Assistant` | Service title shown in OpenAPI docs and `/`. |
| `APP_VERSION` | `1.0.0` | Service version shown in `/` and `/health`. |
| `DATABASE_URL` | `sqlite:///./code_review.db` | SQLAlchemy URL. `postgres://` and `postgresql://` are normalized to `postgresql+psycopg2://`. |
| `JWT_SECRET` | development placeholder | **Change in production.** HMAC key for JWT signing; use a random secret of at least 32 bytes. |
| `JWT_ALGORITHM` | `HS256` | JWT signing algorithm. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `120` | Token lifetime in minutes. |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed browser origins (or a JSON array). Must include your deployed frontend origin. |
| `MAX_UPLOAD_BYTES` | `204800` (200 KB) | Maximum size of an uploaded file or pasted code (UTF-8 bytes). |
| `STATIC_TIMEOUT_SECONDS` | `30` | Timeout for the static-analysis subprocess. |
| `DAILY_REVIEW_LIMIT` | `20` | Max reviews per user in a rolling 24 hours; set `0` to disable. |
| `LLM_MOCK` | `true` | `true` uses the built-in deterministic reviewer; `false` calls a real provider. |
| `LLM_API_KEY` | empty | API key for the AI provider (required when `LLM_MOCK=false`). |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | Base URL of any OpenAI-compatible chat-completions API. |
| `LLM_MODEL` | `gpt-4o-mini` | Model name passed to the provider. |
| `LLM_TIMEOUT_SECONDS` | `45` | Request timeout per AI call. |
| `LLM_MAX_CHARS` | `30000` | Code longer than this is truncated before being sent to the AI provider. |
| `DEBUG` | `true` | Reserved flag; currently not used to change runtime behavior. |
| `FRONTEND_URL` | `http://localhost:5173` | Reserved frontend URL; browser access is controlled by `CORS_ORIGINS`. |

Frontend configuration (`frontend/.env`):

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `/api` | Base URL of the backend API, including `/api`. In local dev, leave it unset so the Vite proxy handles requests. |

---

## How scoring works

Scores are fully deterministic and depend only on the static analyzers and the source code — never on AI output.

| Component | Weight | Formula |
| --- | --- | --- |
| Code quality | 35% | `round(clamp(pylint_score, 0, 10) × 10)` |
| Security | 30% | `clamp(100 − Σ Bandit penalties, 0, 100)`; HIGH = 25, MEDIUM = 10, LOW = 3 |
| Maintainability | 20% | `clamp(round(Radon maintainability index), 0, 100)` |
| Complexity | 15% | `clamp(100 − Σ per-function Radon complexity penalties, 0, 100)` |

Complexity penalties are applied per function (classes are skipped):

| Radon grade | Cyclomatic complexity | Penalty |
| --- | --- | --- |
| A | ≤ 5 | 0 |
| B | ≤ 10 | 2 |
| C | ≤ 20 | 8 |
| D | ≤ 30 | 15 |
| E | ≤ 40 | 25 |
| F | > 40 | 40 |

```text
overall = round(0.35 × quality + 0.30 × security + 0.20 × maintainability + 0.15 × complexity)
```

**Grades:** A ≥ 90, B ≥ 80, C ≥ 70, D ≥ 60, F otherwise.

Edge cases:

- **Syntax errors** force every score to `0` and grade `F`; the syntax error appears as a high-severity Pylint finding and the documentation generator reports that documentation is unavailable.
- **Analyzer failure or timeout** (30 s default) yields a partial result: the failing tool contributes no findings and a warning is stored in `analysis_warnings` and shown on the review page.
- **Pylint findings** are capped at 200 per review (a warning is added when truncated).
- **AI findings** are informational and do not affect any score.

---

## AI reviewer

`LLM_MOCK=true` (the default) uses a local, deterministic pattern-based reviewer — no network calls and no API key. It flags `eval()` / `exec()` calls, bare `except:` blocks, TODO/FIXME markers and functions longer than 25 lines, and records the review with `ai_status = "mock"`. It is intended as a demo fallback, not as a substitute for a real model.

To enable a real model, set these in `backend/.env` and restart the backend:

```env
LLM_MOCK=false
LLM_API_KEY=your-api-key
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
```

Any OpenAI-compatible chat-completions endpoint works, for example:

| Provider | `LLM_BASE_URL` | Example `LLM_MODEL` |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| Ollama (local) | `http://localhost:11434/v1` | `llama3.1` (any non-empty `LLM_API_KEY`) |
| Groq | `https://api.groq.com/openai/v1` | provider model ID |
| OpenRouter | `https://openrouter.ai/api/v1` | provider model ID |
| Together | `https://api.together.xyz/v1` | provider model ID |

How the AI call behaves:

- The prompt treats the submitted code, metrics and static findings as untrusted data and instructs the model to ignore instructions embedded in the code.
- The request asks for JSON with `response_format={"type": "json_object"}`; if the provider rejects `response_format`, the call is retried without it and once more with a repair message. A single retry is attempted on any failure.
- Responses are parsed, validated against a Pydantic schema, and clamped: at most 15 findings, line numbers kept within the file, and text length limits enforced.
- Code longer than `LLM_MAX_CHARS` is truncated before being sent (`ai_truncated = true` on the review).
- If the provider fails after retries or no API key is configured, the review is still saved with `ai_status = "unavailable"` and the error in `ai_error`; static scores and findings are unaffected.
- When a real provider is enabled, the submitted source code is sent to that provider. With the mock reviewer, code never leaves the backend.

---

## API overview

All routes except `/`, `/health`, `/docs`, `/redoc` and the auth endpoints require an `Authorization: Bearer <token>` header. Interactive documentation is available at `/docs`.

| Method & path | Purpose |
| --- | --- |
| `POST /api/auth/register` | Create an account. JSON `{name, email, password}` → `201` with `{access_token, token_type, user}`. |
| `POST /api/auth/login` | Sign in. JSON `{email, password}` → `{access_token, token_type, user}`. |
| `POST /api/auth/logout` | Acknowledge logout (stateless JWT; the client clears its token). |
| `GET /api/users/me` | Current user. |
| `PATCH /api/users/me` | Update `name` and/or `email`. |
| `POST /api/users/me/change-password` | JSON `{current_password, new_password}`. |
| `POST /api/reviews` | Submit a review as `multipart/form-data`: either `file` (a `.py` upload) or `code` (pasted source), plus optional `project_name` or `project_id`. Returns the full review (`201`). |
| `GET /api/reviews` | List reviews. Query: `search`, `project_id`, `min_score`, `max_score`, `sort` (`newest` \| `oldest` \| `score_desc` \| `score_asc`), `page`, `page_size` (default 8, max 50). |
| `GET /api/reviews/{review_id}` | Full review detail including source, metrics, findings, docs and warnings. |
| `DELETE /api/reviews/{review_id}` | Delete a review (`204`); an empty project is removed automatically. |
| `GET /api/reviews/{review_id}/export?format=markdown\|html\|pdf` | Download the report as an attachment. |
| `GET /api/projects` | Projects with review count and latest score/grade. |
| `GET /api/dashboard/summary` | Totals, average scores, recent reviews and score trend. |
| `GET /health` | Liveness + database connectivity. |

Projects are created implicitly: reviews with the same project name (case-insensitive) for the same user are grouped under one project. For pasted snippets without a project name, the project is called "Pasted Snippet"; for uploads it defaults to the file stem.

---

## Database & migrations

Tables: `users`, `projects`, `reviews`. A review stores a snapshot of its source code, scores, metrics, static/AI findings, warnings and generated documentation, so reports remain reproducible even if settings or analyzers change later.

- **Local development:** startup creates tables automatically; no migration step needed.
- **Production:** set `DATABASE_URL` (for example `postgresql://user:password@host:5432/code_review`) and run migrations from `backend/`:

```powershell
alembic upgrade head
```

`alembic/env.py` reads the URL from the app settings, so the same `.env` / environment variables apply. The initial migration (`0001_initial`) creates the full schema.

---

## Tests

Backend (from `backend/`, using the virtualenv):

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

Covers auth and profile flows, static analysis mapping and scoring, review submission and validation, project grouping, search/filter/sort/pagination, ownership and deletion, Markdown/HTML/PDF exports (including HTML escaping), dashboard aggregation and the daily review limit.

Frontend (from `frontend/`):

```powershell
npm.cmd test
npm.cmd run build
```

Covers score formatting/date helpers and the score ring component. The build output goes to `frontend/dist`.

---

## Deployment

The app deploys as two services plus a managed database: a FastAPI backend (Render, Railway, Fly.io, a VM, etc.), a static React frontend (Vercel, Netlify, Cloudflare Pages, etc.) and PostgreSQL.

### Backend (example: Render / Railway)

- **Root directory:** `backend`
- **Build command:** `pip install -r requirements.txt`
- **Start command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Health check path:** `/health`
- **Release / pre-deploy command (recommended):** `alembic upgrade head` — or rely on startup table creation for a first deploy.

Environment variables to set:

```env
DATABASE_URL=postgresql://user:password@host:5432/code_review
JWT_SECRET=<random 48+ byte secret>
DEBUG=false
CORS_ORIGINS=https://your-frontend.example.com
LLM_MOCK=false
LLM_API_KEY=<provider key>
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
```

Optional tuning: `ACCESS_TOKEN_EXPIRE_MINUTES`, `MAX_UPLOAD_BYTES`, `STATIC_TIMEOUT_SECONDS`, `DAILY_REVIEW_LIMIT`, `LLM_TIMEOUT_SECONDS`, `LLM_MAX_CHARS`.

Notes:

- Use a managed PostgreSQL database. The default SQLite file will not survive redeploys on most PaaS platforms and is not shared between instances.
- `CORS_ORIGINS` must list the exact frontend origin(s), including scheme and without a trailing slash. Add preview-deploy origins only if you need them.
- If an async worker runs the analysis, make sure memory/time limits allow Pylint to finish within `STATIC_TIMEOUT_SECONDS`.

### Frontend (example: Vercel or Netlify)

- **Root directory:** `frontend`
- **Framework preset:** Vite
- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Environment variable:** `VITE_API_URL=https://your-backend.example.com/api`

SPA fallback routing is already included: `frontend/vercel.json` rewrites unknown paths to `index.html` on Vercel, and `frontend/public/_redirects` does the same on Netlify. Since `VITE_API_URL` is embedded at build time, redeploy the frontend whenever the backend URL changes.

### Production checklist

- [ ] Strong random `JWT_SECRET` (32+ bytes) and `DEBUG=false`.
- [ ] PostgreSQL `DATABASE_URL` with backups; migrations applied with `alembic upgrade head`.
- [ ] `CORS_ORIGINS` restricted to your real frontend origin(s).
- [ ] `LLM_MOCK=false` with a valid provider key — or keep it `true` to run demo-only.
- [ ] HTTPS on both services; never commit `.env` files.
- [ ] Review `DAILY_REVIEW_LIMIT`, `MAX_UPLOAD_BYTES` and `STATIC_TIMEOUT_SECONDS` for your expected traffic.

---

## Security notes

- Passwords are hashed with bcrypt (72-byte maximum enforced); emails are stored and compared case-insensitively.
- JWTs are signed with `JWT_SECRET` and expire after `ACCESS_TOKEN_EXPIRE_MINUTES`.
- Every review, project, dashboard and export query is scoped to the authenticated user; other users' IDs return `404`.
- Uploads are validated: `.py` extension, size limit, no NUL bytes, strict UTF-8 decoding, non-empty content. Only one of `file` or `code` is accepted.
- Submitted code is never executed. Pylint, Bandit and Radon run in a subprocess against a temporary file with a timeout.
- HTML exports escape all dynamic values. AI output is treated as untrusted text and rendered as text in the UI.
- Login/register responses do not expose password hashes.

---

## Limitations & deferred scope

This is a focused v1 for reviewing single Python files. Known limits and intentionally deferred features:

- **Python only, one file at a time** — no multi-language support, repository cloning, PR integration or multi-file context.
- **Static analysis uses a subprocess, not a hardened container sandbox** — deploy behind authentication (as shipped) and reasonable host-level resource limits before exposing it to untrusted public traffic.
- **Mock AI is pattern-based** — it is deterministic and useful for demos/offline development, not a real AI review. Real AI requires a provider key and sends code to that provider.
- **Stateless auth** — logout clears the client token; there is no server-side revocation, refresh-token rotation, email verification, OAuth (GitHub/Google) or email-based password reset.
- **Single-file documentation** — the generated README outline covers top-level classes and functions from the parsed file only.
- **Export limits** — PDF reports list up to 60 static findings (with a note when truncated); Pylint findings are capped at 200 per review; AI findings are capped at 15.
- **No auto-refactoring, teams/workspaces, Docker/CI config or billing** in this version.
- **AI review quality varies** — model output can be wrong or incomplete; always verify suggestions.

Possible next steps: GitHub OAuth and PR review comments, JavaScript/TypeScript support via ESLint, a Monaco editor with inline finding markers, team workspaces, email flows, Docker Compose and CI pipelines, and queue-backed analysis for larger files.
