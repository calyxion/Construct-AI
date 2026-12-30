# Construct AI

AI-assisted construction site safety monitoring platform combining a React + Vite dashboard, a FastAPI + SQLAlchemy backend, and optional Python computer-vision and posture-analysis scripts.

## Overview

Construct AI monitors construction site safety across live or shared camera feeds, uploaded photos, zone geofencing, ergonomic posture checks, incident triage, and an interactive 2D/3D site twin synced with simulated siren and crane controls.

Some enterprise and hardware integrations are simulated for demonstration. See [DEMO_NOTES.md](DEMO_NOTES.md) for what is real vs simulated and [SECURITY_NOTES.md](SECURITY_NOTES.md) for production hardening requirements.

## Features (Implemented)

- **Dashboard & Triage:** Real-time site safety overview, KPI cards, live risk score, WebSocket event feed (`/ws/events`), global command search (`Ctrl+K`), light/dark mode, and 12h/24h clock toggle.
- **Incidents Management:** Filterable incident feed, single/selected/bulk **Resolve all** (`PATCH /api/events/bulk/status`), Excel-compatible CSV export, and matching landscape (A4 horizontal) **Word (`.doc`)** and **PDF** report exports.
- **Camera Feeds & Photo Inspection:** Built-in host webcam bridge (`CAM-01`, Start/Stop), token-scoped LAN phone/browser share links (`POST /api/stream/share/{camera_id}`), and uploaded image PPE inspection.
- **Posture Analysis:** Single-image and live-buffer 17-keypoint posture analysis using `YOLO11n-Pose` (`ai/pose.py`, `backend/api/pose.py`) with lumbar angle, knee angle, overhead reach, and fall-vector metrics.
- **Incident Explainer:** Plain-language 3-point safety summaries (`What happened`, `Why it matters`, `What to do`) backed by `backend/api/vlm.py`.
- **2D Floor Map & 3D BIM Digital Twin:** Synchronized 40m × 30m site layout (`ZONE-A`, `ZONE-B`, `ZONE-C`), crane and siren interlocks, walking worker simulation with collision/separation, real-time simulated 3D human pose analysis (`Sim pose`), optional live `CAM-01` posture overlay (`Cam pose`), **Test fall** trigger, collapsible HUD cards, and simulated breach alerts.
- **Zones, Workers, Analytics & Reports:** SQLite CRUD for zones (`/api/zones`), worker ID card directory, real stored-event analytics charts (`recharts`), OSHA/HSE report view with CSV/JSON/DOC/PDF exports, weekly summary, and compliance fines with inline fine editing (payment/SMS are simulated).
- **IoT Interlocks & Settings:** Siren trigger/reset and crane e-stop controls (Modbus simulator by default), backend health monitor (`/api/health`), camera endpoint manager, and notification toggles.
- **API Access Guard:** `backend/app/security.py` protects HTTP routes and WebSocket connections (trusts localhost; requires `X-API-Key` or cookie/query key for remote callers unless `PUBLIC_DEMO=true`).
- **Mobile Responsive Shell:** Top sub-module bar and persistent bottom navigation bar (`Today`, `Cameras`, `Site`, `Records`, `Settings`).

## Tech Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS 4, Three.js (`@react-three/fiber`, `@react-three/drei`), Recharts, Axios, Lucide React, Oxlint
- **Backend:** Python 3.11+, FastAPI, Uvicorn, SQLAlchemy 2, SQLite (WAL mode, `PRAGMA foreign_keys=ON`), Pydantic 2, OpenCV, NumPy, Pillow, `python-dotenv`
- **AI / Vision:** Ultralytics YOLO (`yolo11n-pose.pt`, `yolov8n.pt`), OpenCV, NumPy, Shapely, PyTorch
- **Optional HTTPS LAN launcher:** `backend/run_https.py` (requires `cryptography`)

## Prerequisites

- **Python 3.11+**
- **Node.js 20.19+** and npm
- Optional: webcam or video file for live/local detection

## Installation

From the repository root:

```bash
python -m venv .venv
# Windows (PowerShell):
.venv\Scripts\Activate.ps1
# macOS / Linux:
source .venv/bin/activate

pip install -r backend/requirements.txt -r ai/requirements.txt

cd frontend
npm ci
cd ..
```

## Configuration

Copy `.env.example` to `.env` (do not overwrite an existing `.env`):

| Variable | Default | Purpose |
|---|---|---|
| `BACKEND_HOST` | `0.0.0.0` | Backend bind address |
| `BACKEND_PORT` | `8000` | Backend port |
| `DATABASE_URL` | `sqlite:///./constructai.db` | SQLAlchemy database URL |
| `AI_MODEL_PATH` | `ai/models/yolov8n.pt` | Detection model path |
| `CONFIDENCE_THRESHOLD` | `0.5` | Detection confidence threshold |
| `DEBOUNCE_SECONDS` | `10` | Duplicate event debounce window |
| `CAMERA_INDEX` | `0` | Local camera device index |
| `FRONTEND_URL` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed browser origins (comma-separated) |
| `SNAPSHOT_DIR` | `screenshots/snapshots` | Saved snapshot directory |
| `API_KEY` | _(empty)_ | Shared key required for remote clients (empty = localhost only) |
| `TRUST_LOCALHOST` | `true` | Set to `false` behind a reverse proxy or cloud host so every caller requires `API_KEY` |
| `PUBLIC_DEMO` | `false` | When `true`, allows unauthenticated viewing and image analysis |

Optional environment variables used only by the backend if configured: `NVIDIA_API_KEY`, `NVIDIA_BODY_POSE_TARGET`, `NVIDIA_BODY_POSE_FUNCTION_ID` (never expose API keys in frontend code).

## Usage

### Run locally (3 terminals, virtual environment activated)

```bash
# 1. FastAPI backend (http://localhost:8000)
python -m uvicorn backend.app.main:app --port 8000

# 2. React frontend (http://localhost:5173)
cd frontend
npm run dev

# 3. Optional standalone camera vision pipeline
cd ai
python main.py --camera 0
```

On Windows, `start.bat` launches all three processes in separate terminal windows.

> **Security note:** Keep Vite bound to `localhost` (do not run with `--host`). Behind a reverse proxy, configure forwarded headers or remove localhost trust in `backend/app/security.py`.

## Project Structure

```text
.
├── .github/workflows/ci.yml   # Frontend lint/build + Python syntax CI
├── ai/                        # Detection, pose, fall, zones, IoT interlock & VLM helpers
├── backend/
│   ├── api/                   # FastAPI route modules (events, pose, stream, zones, iot, ...)
│   ├── app/                   # main.py entrypoint & security.py middleware
│   ├── database/              # SQLAlchemy models & init_db.py
│   ├── services/              # Risk scoring logic
│   ├── websocket/             # Live event WebSocket manager
│   └── run_https.py           # Optional self-signed HTTPS LAN launcher
├── data/sample-events/        # Seed & offline sample event fixtures
├── frontend/
│   ├── public/favicon.svg     # Yellow HardHat brand favicon
│   └── src/
│       ├── components/        # Navbar, Sidebar, CameraFeedBox, CustomSelect, LiquidTabs, cards
│       ├── pages/             # App screens (Overview, Incidents, Live, Pose, Floor Map, BIM, ...)
│       ├── services/api.js    # Axios API client
│       └── utils/             # siteTwinStore.js, sirenAudio.js, reportExport.js
├── DEMO_NOTES.md              # Simulated vs real features
├── INSTALL.md                 # Setup and demo guide
├── SECURITY_NOTES.md          # Security review findings
└── start.bat                  # Windows launcher
```

## Validation & Build

```bash
# Frontend lint & production build
cd frontend
npm run lint
npm run build

# Python syntax check
cd ..
python -m py_compile ai/main.py ai/detection.py backend/app/main.py backend/api/events.py backend/api/pose.py backend/api/stream.py
```

## Limitations & Known Issues

- No user accounts or role-based access control; authentication uses a single shared `API_KEY` for remote access.
- Fine payments, SMS alerts, SAP sync, workforce vitals, weekly intelligence figures, and Modbus interlocks (default simulator) are simulated for demo purposes.
- No Alembic migrations (schema uses `create_all`; SQLite foreign keys are enforced with `PRAGMA foreign_keys=ON`).
- `frontend/dist` contains the built web app; mobile/desktop native installers are not part of this repository.

## Releases

GitHub Releases are published at [calyxion/Construct-AI Releases](https://github.com/calyxion/Construct-AI/releases).

## Contributing

1. Fork the repository and create a feature branch.
2. Keep simulated demo disclosures in `DEMO_NOTES.md` and keep `backend/app/security.py` in front of every route.
3. Run `npm run lint`, `npm run build`, and Python syntax checks before opening a pull request.

## License

MIT License — see [LICENSE](LICENSE).
