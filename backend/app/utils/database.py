"""
CommerceIQ - SQLite Persistence & Per-User Data Isolation
"""

import json
import os
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.core.config import DB_PATH


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_conn() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_conn()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'analyst',
                active_dataset_path TEXT DEFAULT '',
                created_at TEXT NOT NULL
            )
            """
        )
        # Migration guard for existing DBs
        cols = [r["name"] for r in cur.execute("PRAGMA table_info(users)").fetchall()]
        if "active_dataset_path" not in cols:
            cur.execute("ALTER TABLE users ADD COLUMN active_dataset_path TEXT DEFAULT ''")
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS user_datasets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                dataset_name TEXT NOT NULL,
                file_path TEXT NOT NULL,
                source_type TEXT NOT NULL,
                size_bytes INTEGER NOT NULL DEFAULT 0,
                column_mapping_json TEXT DEFAULT '{}',
                created_at TEXT NOT NULL,
                UNIQUE(user_id, dataset_name)
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS saved_configs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                config_name TEXT NOT NULL,
                dataset_name TEXT NOT NULL,
                column_mapping_json TEXT NOT NULL,
                cleaning_options_json TEXT NOT NULL,
                horizon_days INTEGER NOT NULL DEFAULT 90,
                created_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS identity_reviews (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                dataset_name TEXT NOT NULL,
                match_id TEXT NOT NULL,
                customer_a TEXT NOT NULL,
                customer_b TEXT NOT NULL,
                score REAL NOT NULL,
                reason TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                notes TEXT DEFAULT '',
                reviewed_at TEXT NOT NULL,
                UNIQUE(user_id, dataset_name, match_id)
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS prediction_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                dataset_name TEXT NOT NULL,
                customer_id TEXT NOT NULL,
                historical_spend REAL NOT NULL,
                predicted_clv REAL NOT NULL,
                horizon_days INTEGER NOT NULL,
                model_used TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS cleaning_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                dataset_name TEXT NOT NULL,
                raw_rows INTEGER NOT NULL,
                clean_rows INTEGER NOT NULL,
                removed_rows INTEGER NOT NULL,
                quality_score REAL NOT NULL,
                operations_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS consolidation_audit (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                dataset_name TEXT NOT NULL,
                match_id TEXT NOT NULL,
                primary_customer_id TEXT NOT NULL,
                merged_customer_id TEXT NOT NULL,
                action TEXT NOT NULL,
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL
            )
            """
        )
        conn.commit()
    finally:
        conn.close()


def create_user(name: str, email: str, password_hash: str, role: str = "analyst") -> Dict[str, Any]:
    conn = get_conn()
    try:
        now = _utc_now()
        cur = conn.execute(
            "INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)",
            (name.strip(), email.strip().lower(), password_hash, role, now),
        )
        conn.commit()
        uid = cur.lastrowid
        return {"id": uid, "name": name.strip(), "email": email.strip().lower(), "role": role, "created_at": now}
    finally:
        conn.close()


def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email.strip().lower(),)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_user_by_id(user_id: int) -> Optional[Dict[str, Any]]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT id, name, email, role, active_dataset_path, created_at FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def set_user_active_dataset(user_id: int, file_path: str) -> None:
    conn = get_conn()
    try:
        conn.execute("UPDATE users SET active_dataset_path = ? WHERE id = ?", (file_path, user_id))
        conn.commit()
    finally:
        conn.close()


def register_user_dataset(
    user_id: int,
    dataset_name: str,
    file_path: str,
    source_type: str,
    size_bytes: int,
    column_mapping: Optional[Dict[str, str]] = None,
) -> None:
    conn = get_conn()
    try:
        conn.execute(
            """
            INSERT INTO user_datasets (user_id, dataset_name, file_path, source_type, size_bytes, column_mapping_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id, dataset_name) DO UPDATE SET
                file_path=excluded.file_path,
                source_type=excluded.source_type,
                size_bytes=excluded.size_bytes,
                column_mapping_json=excluded.column_mapping_json
            """,
            (user_id, dataset_name, file_path, source_type, int(size_bytes), json.dumps(column_mapping or {}), _utc_now()),
        )
        conn.commit()
    finally:
        conn.close()


def list_user_datasets(user_id: int) -> List[Dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM user_datasets WHERE user_id = ? ORDER BY id DESC",
            (user_id,),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["column_mapping"] = json.loads(d.pop("column_mapping_json", "{}") or "{}")
            out.append(d)
        return out
    finally:
        conn.close()


def save_dataset_config(
    user_id: int,
    config_name: str,
    dataset_name: str,
    column_mapping: Dict[str, str],
    cleaning_options: Dict[str, Any],
    horizon_days: int,
) -> Dict[str, Any]:
    conn = get_conn()
    try:
        now = _utc_now()
        cur = conn.execute(
            """
            INSERT INTO saved_configs (
                user_id, config_name, dataset_name, column_mapping_json, cleaning_options_json, horizon_days, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, config_name, dataset_name, json.dumps(column_mapping), json.dumps(cleaning_options), int(horizon_days), now),
        )
        conn.commit()
        return {
            "id": cur.lastrowid,
            "config_name": config_name,
            "dataset_name": dataset_name,
            "column_mapping": column_mapping,
            "cleaning_options": cleaning_options,
            "horizon_days": horizon_days,
            "created_at": now,
        }
    finally:
        conn.close()


def list_saved_configs(user_id: int) -> List[Dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM saved_configs WHERE user_id = ? ORDER BY id DESC LIMIT 30",
            (user_id,),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["column_mapping"] = json.loads(d.pop("column_mapping_json", "{}") or "{}")
            d["cleaning_options"] = json.loads(d.pop("cleaning_options_json", "{}") or "{}")
            out.append(d)
        return out
    finally:
        conn.close()


def log_cleaning_run(
    user_id: int,
    dataset_name: str,
    raw_rows: int,
    clean_rows: int,
    removed_rows: int,
    quality_score: float,
    operations: List[Dict[str, Any]],
) -> None:
    conn = get_conn()
    try:
        conn.execute(
            """
            INSERT INTO cleaning_history (
                user_id, dataset_name, raw_rows, clean_rows, removed_rows, quality_score, operations_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, dataset_name, int(raw_rows), int(clean_rows), int(removed_rows), float(quality_score), json.dumps(operations), _utc_now()),
        )
        conn.commit()
    finally:
        conn.close()


def get_cleaning_history(user_id: int, dataset_name: str) -> List[Dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM cleaning_history WHERE user_id = ? AND dataset_name = ? ORDER BY id DESC LIMIT 15",
            (user_id, dataset_name),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["operations"] = json.loads(d.pop("operations_json", "[]") or "[]")
            out.append(d)
        return out
    finally:
        conn.close()


def upsert_identity_review(
    user_id: int,
    dataset_name: str,
    match_id: str,
    customer_a: str,
    customer_b: str,
    score: float,
    reason: str,
    status: str,
    notes: str = "",
) -> None:
    conn = get_conn()
    try:
        conn.execute(
            """
            INSERT INTO identity_reviews (
                user_id, dataset_name, match_id, customer_a, customer_b, score, reason, status, notes, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id, dataset_name, match_id) DO UPDATE SET
                status=excluded.status, notes=excluded.notes, reviewed_at=excluded.reviewed_at
            """,
            (user_id, dataset_name, match_id, customer_a, customer_b, float(score), reason, status, notes, _utc_now()),
        )
        conn.commit()
    finally:
        conn.close()


def get_identity_reviews(user_id: int, dataset_name: str) -> Dict[str, Dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM identity_reviews WHERE user_id = ? AND dataset_name = ?",
            (user_id, dataset_name),
        ).fetchall()
        return {r["match_id"]: dict(r) for r in rows}
    finally:
        conn.close()


def log_prediction(
    user_id: int,
    dataset_name: str,
    customer_id: str,
    historical_spend: float,
    predicted_clv: float,
    horizon_days: int,
    model_used: str,
) -> None:
    conn = get_conn()
    try:
        conn.execute(
            """
            INSERT INTO prediction_history (
                user_id, dataset_name, customer_id, historical_spend, predicted_clv, horizon_days, model_used, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, dataset_name, customer_id, float(historical_spend), float(predicted_clv), int(horizon_days), model_used, _utc_now()),
        )
        conn.commit()
    finally:
        conn.close()


def get_prediction_history(user_id: int, dataset_name: str, limit: int = 50) -> List[Dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM prediction_history WHERE user_id = ? AND dataset_name = ? ORDER BY id DESC LIMIT ?",
            (user_id, dataset_name, limit),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def log_consolidation_audit(
    user_id: int,
    dataset_name: str,
    match_id: str,
    primary_customer_id: str,
    merged_customer_id: str,
    action: str,
    notes: str = "",
) -> None:
    conn = get_conn()
    try:
        conn.execute(
            """
            INSERT INTO consolidation_audit (
                user_id, dataset_name, match_id, primary_customer_id, merged_customer_id, action, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, dataset_name, match_id, primary_customer_id, merged_customer_id, action, notes, _utc_now()),
        )
        conn.commit()
    finally:
        conn.close()


def get_consolidation_audit(user_id: int, dataset_name: str, limit: int = 50) -> List[Dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM consolidation_audit WHERE user_id = ? AND dataset_name = ? ORDER BY id DESC LIMIT ?",
            (user_id, dataset_name, limit),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()
