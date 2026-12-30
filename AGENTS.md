# Handover for a coding agent

Start with INSTALL.md for setup and DEMO_NOTES.md for what is simulated.

Construction safety monitoring: `backend/` FastAPI + SQLAlchemy, `ai/` detection scripts, `frontend/` React + Vite + Tailwind 4.

## Status
Security and theme changes passed Python syntax checks only. Nothing has been installed, built or run.

## Run (from the project root)
1. `pip install -r backend/requirements.txt -r ai/requirements.txt`
2. `python -m uvicorn backend.app.main:app --port 8000`
3. `cd frontend && npm install && npm run dev`

## Rules
- Keep simulated features (DEMO_NOTES.md) and the white + yellow (#ffd21f) theme, set in `frontend/src/index.css`.
- Keep `backend/app/security.py` in front of every route. Never put API_KEY in frontend code.
- Do not overwrite an existing `.env`.

## Layout
Top navigation (`Sidebar.jsx`, grouped), yellow header, flat ruled stats, no glow or gradients. Rules are at the end of `index.css`.

## Test
- `npm run build`; check every page for unreadable text, hard-coded dark colours and chart colours.
- Image analysis, video upload, live stream, alerts over WebSocket.
- A request from another machine without `X-API-Key` must get 401.

## Open issues
- No user accounts or roles: one shared key, entered with the "Access key" button on hosted copies. Serve over HTTPS.
- SQLite does not enforce foreign keys, and there are no migrations (add Alembic).
- Behind a reverse proxy every request looks local: configure uvicorn's forwarded headers, or remove the localhost trust.
- Keep Vite on localhost: exposing it (`--host`) makes every visitor look local.
- `ai/iot_interlocks.py` writes to Modbus (default 127.0.0.1:5020, a simulator). Do not point it at real hardware without user accounts and testing.
- `/ws/events` is the only live socket; the frontend must connect to it.
- Audit remaining route inputs, `ai/` scripts and dependencies.
