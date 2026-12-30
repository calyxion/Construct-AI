"""
run_https.py — Optional local HTTPS launcher for Construct AI backend.

Mobile browsers block live webcam access (getUserMedia) on plain http://<LAN-IP>:8000.
Run this script to serve the exact same FastAPI app over self-signed HTTPS on port 8443
so phones on the same Wi-Fi can stream live video via /api/share-cam/{camera_id}.

Usage (from project root):
    python backend/run_https.py
"""

import datetime
import ipaddress
import pathlib
import socket

import uvicorn
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID


CERT_DIR = pathlib.Path(__file__).resolve().parent / ".certs"
CERT_FILE = CERT_DIR / "lan.pem"
KEY_FILE = CERT_DIR / "lan-key.pem"


def _lan_ips() -> list[str]:
    ips = ["127.0.0.1"]
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        if ip not in ips:
            ips.append(ip)
    except Exception:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip not in ips:
                ips.append(ip)
    except Exception:
        pass
    return ips


def ensure_cert() -> tuple[str, str]:
    CERT_DIR.mkdir(parents=True, exist_ok=True)
    if CERT_FILE.exists() and KEY_FILE.exists():
        return str(CERT_FILE), str(KEY_FILE)

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    now = datetime.datetime.now(datetime.timezone.utc)
    subject = issuer = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Construct AI Local")])

    san = [x509.DNSName("localhost")]
    for ip in _lan_ips():
        san.append(x509.IPAddress(ipaddress.ip_address(ip)))

    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(minutes=5))
        .not_valid_after(now + datetime.timedelta(days=365))
        .add_extension(x509.SubjectAlternativeName(san), critical=False)
        .sign(key, hashes.SHA256())
    )

    KEY_FILE.write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.TraditionalOpenSSL,
            serialization.NoEncryption(),
        )
    )
    CERT_FILE.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    return str(CERT_FILE), str(KEY_FILE)


if __name__ == "__main__":
    cert, key = ensure_cert()
    ips = [ip for ip in _lan_ips() if ip != "127.0.0.1"]
    print(f"[HTTPS] Serving Construct AI on https://{ips[0] if ips else '127.0.0.1'}:8443")
    print("[HTTPS] Accept the self-signed certificate warning once on your phone browser.")
    uvicorn.run(
        "backend.app.main:app",
        host="0.0.0.0",
        port=8443,
        ssl_certfile=cert,
        ssl_keyfile=key,
    )
