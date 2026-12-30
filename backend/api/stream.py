"""
api/stream.py — Live MJPEG video stream endpoint + local-network camera sharing.

The AI module or a shared browser camera POSTs JPEG frames.
The frontend displays the live stream via:  <img src="/api/stream/CAM-01">
When no camera is actively streaming, /api/stream/{camera_id} returns 204 so the UI stays cleanly blank.
"""

import asyncio
import html
import re
import secrets
import socket
import threading
import time
from typing import AsyncGenerator

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, Response, StreamingResponse

router = APIRouter()

CAM_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,32}$")
DEFAULT_CAMERAS = ["CAM-01", "CAM-02", "CAM-03"]
SHARE_TTL_SECONDS = 2 * 60 * 60  # 2 hours
MAX_FRAME_BYTES = 2 * 1024 * 1024
LIVE_THRESHOLD_SECONDS = 6.0


# ---------------------------------------------------------------------------
# In-memory frame buffer + camera-scoped share tokens
# ---------------------------------------------------------------------------

class FrameBuffer:
    def __init__(self):
        self._frames: dict[str, bytes] = {}
        self._timestamps: dict[str, float] = {}
        self._counts: dict[str, int] = {}

    def put(self, camera_id: str, jpeg_bytes: bytes):
        self._frames[camera_id] = jpeg_bytes
        self._timestamps[camera_id] = time.time()
        self._counts[camera_id] = self._counts.get(camera_id, 0) + 1

    def get(self, camera_id: str) -> bytes | None:
        return self._frames.get(camera_id)

    def age(self, camera_id: str) -> float:
        ts = self._timestamps.get(camera_id)
        return (time.time() - ts) if ts else 9999.0

    def is_live(self, camera_id: str) -> bool:
        return camera_id in self._frames and self.age(camera_id) <= LIVE_THRESHOLD_SECONDS

    def frame_count(self, camera_id: str) -> int:
        return self._counts.get(camera_id, 0)

    def clear(self, camera_id: str):
        self._frames.pop(camera_id, None)
        self._timestamps.pop(camera_id, None)

    def all_ids(self) -> list[str]:
        return list(dict.fromkeys([*DEFAULT_CAMERAS, *self._frames.keys()]))


frame_buffer = FrameBuffer()
_share_tokens: dict[str, dict] = {}

# Local host webcam capture (DirectShow-first fallback when browser getUserMedia times out)
_local_cam_lock = threading.Lock()
_local_cam_stop = threading.Event()
_local_cam_thread: threading.Thread | None = None
_local_cam_target: str | None = None
_local_cam_error: str | None = None


def _local_webcam_worker(camera_id: str, device_index: int, stop_event: threading.Event):
    global _local_cam_error, _local_cam_target
    cap = None
    try:
        import cv2
        backends = []
        if hasattr(cv2, "CAP_DSHOW"):
            backends.append(("DSHOW", cv2.CAP_DSHOW))
        if hasattr(cv2, "CAP_MSMF"):
            backends.append(("MSMF", cv2.CAP_MSMF))
        backends.append(("DEFAULT", cv2.CAP_ANY))

        first_frame = None
        for _, backend in backends:
            if stop_event.is_set():
                return
            c = None
            try:
                c = cv2.VideoCapture(device_index, backend)
                if c.isOpened():
                    # Read at native default resolution (avoids extra DirectShow graph renegotiation)
                    ok, frame = c.read()
                    if ok and frame is not None:
                        cap = c
                        first_frame = frame
                        _local_cam_error = None
                        break
                c.release()
            except Exception:
                if c is not None:
                    try:
                        c.release()
                    except Exception:
                        pass

        if cap is None:
            _local_cam_error = f"Could not open host camera #{device_index} (check if another app is using it)"
            return

        # Push first frame immediately so the MJPEG stream goes live without waiting
        if first_frame is not None and not stop_event.is_set():
            ok_enc, buf = cv2.imencode(".jpg", first_frame, [int(cv2.IMWRITE_JPEG_QUALITY), 68])
            if ok_enc:
                frame_buffer.put(camera_id, buf.tobytes())

        fail_streak = 0
        while not stop_event.is_set():
            ok, frame = cap.read()
            if not ok or frame is None:
                fail_streak += 1
                if fail_streak >= 15:
                    _local_cam_error = "Host camera stopped returning frames"
                    break
                time.sleep(0.08)
                continue
            fail_streak = 0
            if stop_event.is_set():
                break
            ok_enc, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 68])
            if ok_enc and not stop_event.is_set():
                frame_buffer.put(camera_id, buf.tobytes())
            stop_event.wait(0.033)  # wakes up immediately when Stop is clicked
    except Exception as e:
        _local_cam_error = str(e)
    finally:
        if cap is not None:
            try:
                cap.release()
            except Exception:
                pass
            cap = None
        frame_buffer.clear(camera_id)
        with _local_cam_lock:
            if _local_cam_target == camera_id and stop_event is _local_cam_stop:
                _local_cam_target = None


def _stop_local_webcam() -> bool:
    """Stop active local webcam thread. Returns True if cleanly stopped or none running."""
    global _local_cam_stop, _local_cam_thread, _local_cam_target
    with _local_cam_lock:
        old_stop = _local_cam_stop
        old_thread = _local_cam_thread
        old_target = _local_cam_target
        old_stop.set()
        _local_cam_target = None
    if old_thread is not None and old_thread.is_alive():
        old_thread.join(timeout=4.0)
        if old_thread.is_alive():
            return False
    if old_target:
        frame_buffer.clear(old_target)
    with _local_cam_lock:
        if _local_cam_thread is old_thread:
            _local_cam_thread = None
    return True


def _check_cam_id(camera_id: str) -> str:
    if not CAM_ID_RE.match(camera_id):
        raise HTTPException(status_code=400, detail="Invalid camera ID")
    return camera_id


def verify_share_token(camera_id: str, token: str) -> bool:
    entry = _share_tokens.get(camera_id)
    if not entry or not token:
        return False
    if time.time() >= entry["expires_at"]:
        _share_tokens.pop(camera_id, None)
        return False
    return secrets.compare_digest(entry["token"].encode(), token.encode())


def _get_lan_ips() -> list[str]:
    ips: list[str] = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(("8.8.8.8", 80))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127."):
                ips.append(ip)
        finally:
            s.close()
    except Exception:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
    except Exception:
        pass
    return ips


# ---------------------------------------------------------------------------
# AI module pushes annotated frames here
# ---------------------------------------------------------------------------

@router.post("/frame/{camera_id}", status_code=204)
async def receive_frame(camera_id: str, request: Request):
    """Receive a JPEG frame from the AI module."""
    _check_cam_id(camera_id)
    body = await request.body()
    if len(body) > MAX_FRAME_BYTES or (camera_id not in frame_buffer._frames and len(frame_buffer._frames) >= 32):
        return Response(status_code=413)
    if body:
        frame_buffer.put(camera_id, body)
    return Response(status_code=204)


# ---------------------------------------------------------------------------
# Camera status & share-link management (dashboard-authenticated)
# ---------------------------------------------------------------------------

@router.get("/stream/status")
def stream_status():
    """Return real live status for every camera plus host LAN IPs."""
    now = time.time()
    cameras = {}
    for cid in frame_buffer.all_ids():
        entry = _share_tokens.get(cid)
        shared = bool(entry and now < entry["expires_at"])
        live = frame_buffer.is_live(cid)
        age = frame_buffer.age(cid)
        cameras[cid] = {
            "live": live,
            "age_s": round(age, 1) if cid in frame_buffer._timestamps else None,
            "frames": frame_buffer.frame_count(cid),
            "shared": shared,
            "local_webcam": (_local_cam_target == cid),
        }
    return {
        "cameras": cameras,
        "lan_ips": _get_lan_ips(),
        "local_webcam": {
            "active": _local_cam_target is not None,
            "camera_id": _local_cam_target,
            "error": _local_cam_error,
        },
    }


@router.post("/stream/local-webcam/{camera_id}/start")
def start_local_webcam(camera_id: str, device_index: int = Query(0, ge=0, le=8)):
    """Start capturing from the host PC webcam via OpenCV (DirectShow-first)."""
    global _local_cam_stop, _local_cam_thread, _local_cam_target, _local_cam_error
    _check_cam_id(camera_id)
    if not _stop_local_webcam():
        raise HTTPException(
            status_code=503,
            detail="Previous camera session is still releasing the USB webcam. Close any other tab/app using the camera and retry in a few seconds.",
        )
    frame_buffer.clear(camera_id)
    time.sleep(0.2)  # let Windows UVC/MSMF driver finish releasing the handle
    with _local_cam_lock:
        stop_ev = threading.Event()
        _local_cam_stop = stop_ev
        _local_cam_target = camera_id
        _local_cam_error = None
        t = threading.Thread(
            target=_local_webcam_worker,
            args=(camera_id, device_index, stop_ev),
            daemon=True,
        )
        _local_cam_thread = t
        t.start()

    # Wait briefly so callers know immediately if the device opened or failed
    deadline = time.time() + 8.0
    while time.time() < deadline:
        if frame_buffer.is_live(camera_id):
            return {"started": True, "camera_id": camera_id, "device_index": device_index}
        if _local_cam_error:
            raise HTTPException(status_code=503, detail=_local_cam_error)
        time.sleep(0.15)
    return {"started": True, "camera_id": camera_id, "device_index": device_index, "warming_up": True}


@router.delete("/stream/local-webcam/{camera_id}/stop")
@router.post("/stream/local-webcam/{camera_id}/stop")
def stop_local_webcam(camera_id: str):
    """Stop the host webcam immediately (supports POST for navigator.sendBeacon on tab close)."""
    _check_cam_id(camera_id)
    _stop_local_webcam()
    frame_buffer.clear(camera_id)
    return {"stopped": True, "camera_id": camera_id}


@router.post("/stream/share/{camera_id}")
def create_share_link(camera_id: str, request: Request):
    """Create (or rotate) a short-lived token-scoped URL so a phone/browser can stream into this camera."""
    _check_cam_id(camera_id)
    token = secrets.token_urlsafe(24)
    expires_at = time.time() + SHARE_TTL_SECONDS
    _share_tokens[camera_id] = {"token": token, "expires_at": expires_at}

    port = request.url.port or 8000
    scheme = request.url.scheme or "http"
    lan_ips = _get_lan_ips()
    primary_host = lan_ips[0] if lan_ips else (request.url.hostname or "127.0.0.1")
    path = f"/api/share-cam/{camera_id}?token={token}"
    lan_url = f"{scheme}://{primary_host}:{port}{path}"
    local_url = f"{scheme}://127.0.0.1:{port}{path}"

    return {
        "camera_id": camera_id,
        "lan_url": lan_url,
        "local_url": local_url,
        "all_urls": [f"{scheme}://{ip}:{port}{path}" for ip in lan_ips],
        "expires_in_seconds": SHARE_TTL_SECONDS,
    }


@router.delete("/stream/share/{camera_id}")
def revoke_share_link(camera_id: str):
    """Invalidate the active share link for a camera."""
    _check_cam_id(camera_id)
    _share_tokens.pop(camera_id, None)
    return {"camera_id": camera_id, "shared": False}


# ---------------------------------------------------------------------------
# Public token-scoped phone/browser camera sender page
# ---------------------------------------------------------------------------

def _share_page_html(camera_id: str, token: str) -> str:
    cam_esc = html.escape(camera_id, quote=True)
    tok_esc = html.escape(token, quote=True)
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<title>Share Camera · {cam_esc} · Construct AI</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap" rel="stylesheet" />
<style>
  :root {{
    --font-primary: 'Oswald', 'Barlow', system-ui, sans-serif;
    --font-secondary: 'Barlow', system-ui, -apple-system, 'Segoe UI', sans-serif;
    --ease: cubic-bezier(.22, 1, .36, 1);
    --spring: cubic-bezier(.34, 1.4, .5, 1);
  }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; font-family: var(--font-secondary); background: #faf9f6; color: #1f1e1a; line-height: 1.45; }}
  header {{ height: 58px; background: #ffffff; border-bottom: 1px solid #e5e3dc; padding: 0 18px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }}
  .brand {{ display: flex; align-items: center; gap: 10px; }}
  .mark {{ width: 32px; height: 32px; border-radius: 8px; background: #ffd21f; color: #1f1e1a; display: flex; align-items: center; justify-content: center; font-family: var(--font-primary); font-weight: 700; font-size: 16px; }}
  .title {{ font-family: var(--font-primary); font-size: 15px; font-weight: 700; letter-spacing: .08em; color: #1f1e1a; line-height: 1.1; }}
  .sub {{ font-size: 11px; color: #6b675c; font-weight: 500; }}
  .cam-chip {{ font-family: var(--font-primary); font-size: 12px; font-weight: 600; letter-spacing: .04em; background: #f7f6f2; border: 1px solid #e5e3dc; border-radius: 999px; padding: 4px 12px; color: #1f1e1a; }}
  main {{ max-width: 560px; margin: 0 auto; padding: 18px; display: grid; gap: 14px; animation: pageEnter .38s var(--ease) backwards; }}
  .card {{ background: #fff; border: 1px solid #e5e3dc; border-radius: 12px; padding: 16px; display: grid; gap: 12px; }}
  .stage {{ width: 100%; aspect-ratio: 4/3; background: #161513; border: 1px solid #e5e3dc; border-radius: 10px; overflow: hidden; display: flex; align-items: center; justify-content: center; }}
  video, #preview {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .row {{ display: flex; gap: 8px; flex-wrap: wrap; }}
  button, .file-btn {{ flex: 1; min-height: 44px; padding: 0 16px; border-radius: 999px; border: 1px solid #c9c3b2; font-family: var(--font-secondary); font-weight: 600; font-size: 14px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; text-align: center; transition: background-color .22s var(--ease), border-color .22s var(--ease), transform .24s var(--spring); }}
  button:active:not(:disabled), .file-btn:active {{ transform: scale(.96); }}
  .primary {{ background: #ffd21f; color: #1f1e1a; border-color: #e5b800; }}
  .primary:hover:not(:disabled) {{ background: #ffdd55; }}
  .secondary {{ background: #fff; color: #1f1e1a; border-color: #d5cfbe; }}
  .secondary:hover:not(:disabled) {{ background: #f7f6f2; }}
  .danger {{ background: #b42318; color: #fff; border-color: #991b14; }}
  button:disabled {{ opacity: .5; cursor: not-allowed; }}
  .meta {{ display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: #57534a; font-variant-numeric: tabular-nums; }}
  .status {{ font-size: 13px; font-weight: 600; color: #1f1e1a; }}
  .status.live {{ color: #0f6b3b; }}
  .status.err {{ color: #b42318; }}
  .hint {{ font-size: 12px; color: #57534a; line-height: 1.5; background: #faf9f6; border: 1px solid #e5e3dc; border-radius: 8px; padding: 10px 12px; }}
  input[type=file] {{ display: none; }}
  @keyframes pageEnter {{ from {{ opacity: 0; transform: translateY(10px); }} to {{ opacity: 1; transform: none; }} }}
  @media (prefers-reduced-motion: reduce) {{ main, button, .file-btn {{ animation: none; transition: none; }} }}
</style>
</head>
<body>
<header>
  <div class="brand">
    <div class="mark" aria-hidden="true">C</div>
    <div>
      <div class="title">CONSTRUCT AI</div>
      <div class="sub">Share camera</div>
    </div>
  </div>
  <span class="cam-chip">{cam_esc}</span>
</header>
<main>
  <div class="card">
    <div class="stage">
      <video id="video" playsinline muted autoplay style="display:none"></video>
      <img id="preview" alt="Captured preview" style="display:none" />
      <span id="blank" style="color:#a8a29e;font-size:13px">Camera inactive</span>
    </div>
    <div class="meta">
      <span id="status" class="status">Ready to share to {cam_esc}</span>
      <span id="counter">0 frames</span>
    </div>
    <div class="row">
      <button id="startBtn" class="primary">Start live camera</button>
      <button id="flipBtn" class="secondary" disabled>Flip camera</button>
      <button id="stopBtn" class="danger" disabled>Stop</button>
    </div>
    <div class="row">
      <label class="file-btn secondary">
        Send photo snapshot
        <input id="photoInput" type="file" accept="image/*" capture="environment" />
      </label>
    </div>
    <div id="httpHint" class="hint" style="display:none">
      Mobile browsers block live camera on plain <b>http://</b> LAN links. Use <b>Send photo snapshot</b> above, serve over HTTPS, or in Chrome on your phone open <code>chrome://flags/#unsafely-treat-insecure-origin-as-secure</code> and add <b id="originText"></b>.
    </div>
  </div>
</main>
<script>
const CAM_ID = {cam_esc!r};
const TOKEN = {tok_esc!r};
const ENDPOINT = `/api/share-cam/${{encodeURIComponent(CAM_ID)}}/frame?token=${{encodeURIComponent(TOKEN)}}`;

const video = document.getElementById('video');
const preview = document.getElementById('preview');
const blank = document.getElementById('blank');
const statusEl = document.getElementById('status');
const counterEl = document.getElementById('counter');
const startBtn = document.getElementById('startBtn');
const flipBtn = document.getElementById('flipBtn');
const stopBtn = document.getElementById('stopBtn');
const photoInput = document.getElementById('photoInput');
const httpHint = document.getElementById('httpHint');
document.getElementById('originText').textContent = window.location.origin;

const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d');
let stream = null;
let timer = null;
let busy = false;
let starting = false;
let frames = 0;
let facingMode = 'environment';
let selectedDeviceId = '';

function setStatus(text, cls = '') {{
  statusEl.textContent = text;
  statusEl.className = 'status ' + cls;
}}

function friendlyCamError(err) {{
  const name = err?.name || '';
  const msg = String(err?.message || '');
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return 'Camera permission denied — allow camera access in browser settings';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'No camera found on this device';
  if (name === 'NotReadableError' || name === 'TrackStartError') return 'Camera is busy in another app or tab — close it and retry';
  if (name === 'AbortError' || /timeout/i.test(msg)) return 'Camera timed out starting — try again or close other camera apps';
  if (name === 'OverconstrainedError') return 'Camera does not support requested mode — falling back';
  return msg || 'Could not start camera';
}}

if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {{
  httpHint.style.display = 'block';
}}

async function pushBlob(blob) {{
  const res = await fetch(ENDPOINT, {{
    method: 'POST',
    headers: {{ 'Content-Type': 'image/jpeg', 'X-Share-Token': TOKEN }},
    body: blob,
  }});
  if (!res.ok) throw new Error(res.status === 401 ? 'Share link expired or revoked' : `Upload failed (${{res.status}})`);
  frames += 1;
  counterEl.textContent = `${{frames}} frame${{frames === 1 ? '' : 's'}}`;
}}

function stopStream(silent = false) {{
  if (timer) {{
    if (typeof timer === 'number') clearInterval(timer);
    timer = null;
  }}
  if (stream) {{
    stream.getTracks().forEach(t => {{
      try {{ t.onended = null; t.stop(); }} catch (_) {{}}
    }});
    stream = null;
  }}
  video.srcObject = null;
  video.style.display = 'none';
  if (preview.style.display === 'none') blank.style.display = 'block';
  startBtn.disabled = false;
  flipBtn.disabled = true;
  stopBtn.disabled = true;
  if (!silent) setStatus('Stopped');
}}

async function acquireStream() {{
  const candidates = [];
  if (selectedDeviceId) {{
    candidates.push({{ video: {{ deviceId: {{ exact: selectedDeviceId }}, width: {{ ideal: 640 }}, height: {{ ideal: 480 }} }}, audio: false }});
    candidates.push({{ video: {{ deviceId: {{ exact: selectedDeviceId }} }}, audio: false }});
  }}
  candidates.push({{ video: {{ facingMode: {{ ideal: facingMode }}, width: {{ ideal: 640 }}, height: {{ ideal: 480 }} }}, audio: false }});
  candidates.push({{ video: true, audio: false }});

  let lastErr = null;
  for (const constraints of candidates) {{
    try {{
      return await navigator.mediaDevices.getUserMedia(constraints);
    }} catch (err) {{
      lastErr = err;
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError' || err?.name === 'NotFoundError') {{
        throw err;
      }}
      await new Promise(r => setTimeout(r, 250));
    }}
  }}
  throw lastErr || new Error('Timeout starting video source');
}}

async function startStream(isRetry = false) {{
  if (starting) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {{
    httpHint.style.display = 'block';
    setStatus('Live camera blocked on HTTP — use photo snapshot or HTTPS', 'err');
    return;
  }}
  starting = true;
  startBtn.disabled = true;
  stopStream(true);
  setStatus(isRetry ? 'Retrying camera…' : 'Starting camera (may take a few seconds)…');
  await new Promise(r => setTimeout(r, isRetry ? 450 : 250));

  try {{
    const s = await acquireStream();
    stream = s;
    const track = s.getVideoTracks()[0];
    if (track) {{
      const settings = track.getSettings?.();
      if (settings?.deviceId) selectedDeviceId = settings.deviceId;
      track.onended = () => {{
        stopStream(true);
        setStatus('Camera disconnected or taken by another app', 'err');
      }};
    }}
    video.srcObject = s;
    await new Promise((resolve) => {{
      if (video.readyState >= 1) return resolve();
      video.onloadedmetadata = () => resolve();
      setTimeout(resolve, 2500);
    }});
    await video.play();
    preview.style.display = 'none';
    blank.style.display = 'none';
    video.style.display = 'block';
    startBtn.disabled = true;
    flipBtn.disabled = false;
    stopBtn.disabled = false;
    setStatus(`Streaming live to ${{CAM_ID}}`, 'live');

    // Size canvas ONCE instead of reallocating GPU buffer on every frame
    const maxW = 640;
    const scale = video.videoWidth ? Math.min(1, maxW / video.videoWidth) : 1;
    canvas.width = Math.max(160, Math.round((video.videoWidth || 640) * scale));
    canvas.height = Math.max(120, Math.round((video.videoHeight || 480) * scale));

    // Self-paced upload loop: never piles up frames when Wi-Fi or startup is slow
    const targetIntervalMs = 95;
    let activeLoop = true;
    const sendLoop = async () => {{
      if (!activeLoop || !stream || timer !== sendLoop) return;
      const t0 = performance.now();
      if (video.readyState >= 2 && video.videoWidth) {{
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.62));
        if (blob && activeLoop && stream) {{
          try {{
            await pushBlob(blob);
          }} catch (err) {{
            setStatus(err.message, 'err');
            stopStream(true);
            activeLoop = false;
            return;
          }}
        }}
      }}
      const elapsed = performance.now() - t0;
      const wait = Math.max(25, targetIntervalMs - elapsed);
      setTimeout(sendLoop, wait);
    }};
    timer = sendLoop;
    sendLoop();
  }} catch (err) {{
    starting = false;
    const isTransient = err?.name === 'AbortError' || err?.name === 'NotReadableError' || /timeout/i.test(String(err?.message || ''));
    if (isTransient && !isRetry) {{
      return startStream(true);
    }}
    startBtn.disabled = false;
    setStatus(friendlyCamError(err), 'err');
    httpHint.style.display = 'block';
  }} finally {{
    starting = false;
  }}
}}

startBtn.addEventListener('click', () => startStream(false));
flipBtn.addEventListener('click', () => {{
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  selectedDeviceId = '';
  startStream(false);
}});
stopBtn.addEventListener('click', () => stopStream(false));

photoInput.addEventListener('change', async (e) => {{
  const file = e.target.files?.[0];
  if (!file) return;
  try {{
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {{
      const scale = Math.min(1, 960 / img.width);
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(async (blob) => {{
        try {{
          if (blob) {{
            await pushBlob(blob);
            preview.src = url;
            blank.style.display = 'none';
            video.style.display = 'none';
            preview.style.display = 'block';
            setStatus(`Snapshot sent to ${{CAM_ID}}`, 'live');
          }}
        }} catch (err) {{
          setStatus(err.message, 'err');
        }}
      }}, 'image/jpeg', 0.8);
    }};
    img.src = url;
  }} catch (err) {{
    setStatus(err.message, 'err');
  }} finally {{
    photoInput.value = '';
  }}
}});

window.addEventListener('beforeunload', stopStream);
</script>
</body>
</html>"""


@router.get("/share-cam/{camera_id}", response_class=HTMLResponse)
def share_camera_page(camera_id: str, token: str = Query("")):
    _check_cam_id(camera_id)
    if not verify_share_token(camera_id, token):
        raise HTTPException(status_code=401, detail="Invalid or expired share link")
    return HTMLResponse(
        _share_page_html(camera_id, token),
        headers={"Cache-Control": "no-store"},
    )


@router.post("/share-cam/{camera_id}/frame", status_code=204)
async def receive_shared_frame(camera_id: str, request: Request, token: str = Query("")):
    _check_cam_id(camera_id)
    tok = request.headers.get("x-share-token") or token
    if not verify_share_token(camera_id, tok):
        raise HTTPException(status_code=401, detail="Invalid or expired share link")
    body = await request.body()
    if not body:
        raise HTTPException(status_code=400, detail="Empty frame")
    if len(body) > MAX_FRAME_BYTES:
        return Response(status_code=413)
    frame_buffer.put(camera_id, body)
    return Response(status_code=204)


# ---------------------------------------------------------------------------
# MJPEG stream generator (blank / 204 when no camera is live — no fake placeholder)
# ---------------------------------------------------------------------------

BOUNDARY = "mjpegframe"


async def _mjpeg_generator(camera_id: str) -> AsyncGenerator[bytes, None]:
    interval = 0.033
    last_sent_count = -1

    # Push latest available frame immediately on connect so viewer never waits
    initial = frame_buffer.get(camera_id)
    if initial is not None:
        last_sent_count = frame_buffer.frame_count(camera_id)
        header = (
            f"--{BOUNDARY}\r\n"
            f"Content-Type: image/jpeg\r\n"
            f"Content-Length: {len(initial)}\r\n\r\n"
        ).encode()
        yield header + initial + b"\r\n"

    while True:
        if not frame_buffer.is_live(camera_id):
            break
        count = frame_buffer.frame_count(camera_id)
        frame = frame_buffer.get(camera_id)
        if frame is not None and count != last_sent_count:
            header = (
                f"--{BOUNDARY}\r\n"
                f"Content-Type: image/jpeg\r\n"
                f"Content-Length: {len(frame)}\r\n\r\n"
            ).encode()
            yield header + frame + b"\r\n"
            last_sent_count = count
        await asyncio.sleep(interval)


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@router.get("/stream/{camera_id}")
async def mjpeg_stream(camera_id: str = "CAM-01"):
    """Live MJPEG stream. Returns 204 when no camera is actively sending frames."""
    _check_cam_id(camera_id)
    if not frame_buffer.is_live(camera_id):
        return Response(status_code=204, headers={"Cache-Control": "no-store"})
    return StreamingResponse(
        _mjpeg_generator(camera_id),
        media_type=f"multipart/x-mixed-replace; boundary={BOUNDARY}",
        headers={
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma":        "no-cache",
            "Expires":       "0",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/stream")
async def mjpeg_stream_default():
    return await mjpeg_stream("CAM-01")
