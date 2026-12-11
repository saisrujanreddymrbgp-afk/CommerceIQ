"""
CommerceIQ - Core Application Configuration
Reads environment variables cleanly and avoids hardcoded secrets.
"""

import os
import secrets


BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PROJECT_ROOT = os.path.dirname(BACKEND_DIR)

DATA_DIR = os.path.join(PROJECT_ROOT, "data")
BUNDLED_DIR = os.path.join(DATA_DIR, "bundled")
UPLOAD_DIR = os.path.join(DATA_DIR, "uploads")
PROCESSED_DIR = os.path.join(DATA_DIR, "processed")
MODELS_DIR = os.path.join(PROJECT_ROOT, "models")
REPORTS_DIR = os.path.join(PROJECT_ROOT, "reports")
DB_PATH = os.path.join(DATA_DIR, "commerceiq.db")


def _load_or_create_secret() -> str:
    env_secret = os.environ.get("COMMERCEIQ_SECRET_KEY", "").strip()
    if env_secret and env_secret != "replace-with-a-random-32-byte-secret-in-production":
        return env_secret
    os.makedirs(DATA_DIR, exist_ok=True)
    key_file = os.path.join(DATA_DIR, ".secret_key")
    if os.path.exists(key_file):
        with open(key_file, "r", encoding="utf-8") as f:
            existing = f.read().strip()
            if existing:
                return existing
    generated = secrets.token_hex(32)
    with open(key_file, "w", encoding="utf-8") as f:
        f.write(generated)
    return generated


SECRET_KEY = _load_or_create_secret()
TOKEN_EXPIRE_HOURS = int(os.environ.get("COMMERCEIQ_TOKEN_EXPIRE_HOURS", "24"))
MAX_UPLOAD_BYTES = int(os.environ.get("COMMERCEIQ_MAX_UPLOAD_MB", "100")) * 1024 * 1024
ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".xls", ".zip"}
