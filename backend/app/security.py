"""Access control: this machine is trusted; everyone else needs API_KEY.
PUBLIC_DEMO=true also lets visitors view data and try the image analysis."""
import os
import re
import secrets
from urllib.parse import unquote

from fastapi.responses import JSONResponse

LOCAL = {"127.0.0.1", "::1"}
DEMO_POSTS = {"/api/analyze-image", "/api/pose/analyse", "/api/pose/analyse-upload", "/api/vlm/explain", "/api/vlm/explain-upload"}
SHARE_RE = re.compile(r"^/api/share-cam/([A-Za-z0-9_-]{1,32})(/frame)?$")
MAX_IMAGE = 10 * 1024 * 1024
MAX_VIDEO = 200 * 1024 * 1024


def _share_allowed(method, path, token):
    m = SHARE_RE.match(path)
    if not m or not token:
        return False
    cam_id, is_frame = m.group(1), bool(m.group(2))
    if (is_frame and method != "POST") or (not is_frame and method != "GET"):
        return False
    try:
        from ..api.stream import verify_share_token
    except ImportError:
        from backend.api.stream import verify_share_token
    return verify_share_token(cam_id, token)


def _trusted_origins():
    raw = os.getenv("FRONTEND_URL", "http://localhost:5173,http://127.0.0.1:5173")
    return {o.strip().rstrip("/") for o in raw.split(",") if o.strip()}


def allowed(host, method, path, key):
    expected = os.getenv("API_KEY", "")
    trust_local = os.getenv("TRUST_LOCALHOST", "true").lower() == "true"
    if (trust_local and host in LOCAL) or (expected and secrets.compare_digest(key.encode(), expected.encode())):
        return True
    if os.getenv("PUBLIC_DEMO", "").lower() != "true":
        return False
    return method in ("GET", "HEAD") or path in DEMO_POSTS


async def guard(request, call_next):
    path, method = request.url.path, request.method
    host = request.client.host if request.client else ""
    # Stops other websites in your browser from sending commands to the local server
    origin = (request.headers.get("origin") or "").rstrip("/")
    trusted = _trusted_origins()
    if method not in ("GET", "HEAD", "OPTIONS") and origin and origin not in trusted:
        return JSONResponse({"detail": "Untrusted origin"}, status_code=403)
    share_token = request.headers.get("x-share-token") or request.query_params.get("token", "")
    key = request.headers.get("x-api-key") or unquote(request.cookies.get("api_key", ""))
    if method != "OPTIONS" and not _share_allowed(method, path, share_token) and not allowed(host, method, path, key):
        return JSONResponse({"detail": "Not authorised"}, status_code=401)
    if method in ("POST", "PUT", "PATCH"):
        length = request.headers.get("content-length", "")
        limit = MAX_VIDEO if path == "/api/upload-video" else MAX_IMAGE * 2
        if length and (not length.isdigit() or int(length) > limit):
            return JSONResponse({"detail": "Upload too large or invalid content-length"}, status_code=413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    return response
