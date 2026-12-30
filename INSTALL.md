# Construct AI: installation and user guide

Construction site safety monitoring: a camera script detects risks, a FastAPI backend stores them, a React dashboard shows them.

> This version has not been installed or run since the latest changes. Test it well before a demo.

## 1. Requirements
- Python 3.11
- Node.js 20.19 or newer
- A webcam or a video file
- Internet for the first install (model files may also download on first run)

## 2. Install (from the project folder)
    python -m venv .venv
    .venv\Scripts\activate          (Mac/Linux: source .venv/bin/activate)
    pip install -r backend/requirements.txt -r ai/requirements.txt
    cd frontend
    npm install
    cd ..

## 3. Settings
Copy `.env.example` to `.env` in the project folder. Do not overwrite an existing one.

| Setting | Meaning |
|---|---|
| `API_KEY` | Long random key for access from other machines. Empty = this computer only |
| `PUBLIC_DEMO` | `true` lets visitors view data and analyse images |
| `FRONTEND_URL` | Site addresses allowed to send requests, comma separated |
| `DATABASE_URL` | Defaults to a local SQLite file |

## 4. Run
Windows: activate the virtual environment, then run `start.bat` from that terminal.

Or use three terminals, each with the environment activated:

    python -m uvicorn backend.app.main:app --port 8000
    cd ai && python main.py --camera 0
    cd frontend && npm run dev

Open http://localhost:5173. The camera script defaults to camera 1; use `--camera 0` for a built-in webcam, or `--video path/to/file.mp4`.

## 5. Using the dashboard
- **Today:** overview, incidents, alert reasons
- **Cameras:** live feed, photo inspection, posture, incident explainer
- **Site:** floor map, zones, workers, BIM model, siren and crane
- **Records:** reports, weekly summary, fines
- **Settings**

The scenario menu in the header loads built-in sample data.

## 6. Hosting
Serve over HTTPS, set `API_KEY` and `FRONTEND_URL`, then press **Access key** in the header. The backend trusts requests from its own machine, so behind a reverse proxy you must configure forwarded client addresses first, or everyone is trusted.
A camera script on another computer needs `BACKEND_URL` and `API_KEY` set as environment variables.

## 7. Troubleshooting
| Problem | Try |
|---|---|
| `No module named ...` | Activate `.venv` and repeat the pip install |
| Camera does not open | `--camera 0`, and close other apps using the webcam |
| 401 Not authorised | Enter the access key, or open the app on the backend computer |
| 403 Untrusted origin | Add your site address to `FRONTEND_URL` |
| Incident list fails on an old database | Back up and rename `constructai.db`, then restart |
| Port in use | Close the old terminal using 8000 or 5173 |

## 8. Before presenting
- [ ] `npm run build` succeeds
- [ ] A camera alert appears under Incidents with its photo
- [ ] Every page opens and is readable, also at phone width

## More
- `DEMO_NOTES.md`: what is simulated, security and limits (read before judging)
- `AGENTS.md`: notes for a coding agent
