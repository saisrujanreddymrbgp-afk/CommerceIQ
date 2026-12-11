"""
CommerceIQ - 4-Level Duplicate Detection & Customer Entity Resolution
Level 1: Exact Duplicate Rows
Level 2: Transaction Duplicate Detection (distinguishes multi-item invoices from repeated SKU lines)
Level 3: Customer Entity Resolution (Email normalization, Phone normalization, RapidFuzz Name/Address,
         TF-IDF similarity, graph-based connected-component grouping; manual confirmation required)
Level 4: Consolidated Duplicate Report with honest Online Retail II PII limitation notice
"""

import re
from typing import Any, Dict, List, Optional, Set, Tuple

import numpy as np
import pandas as pd
from rapidfuzz import fuzz
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.ml.ingestion import clean_numeric_series


def _normalize_email(email: str) -> str:
    s = str(email or "").strip().lower()
    if "@" not in s:
        return s
    local, domain = s.split("@", 1)
    if domain in {"gmail.com", "googlemail.com"}:
        local = local.split("+", 1)[0].replace(".", "")
    else:
        local = local.split("+", 1)[0]
    return f"{local}@{domain}"


def _normalize_phone(phone: str) -> str:
    digits = "".join(ch for ch in str(phone or "") if ch.isdigit())
    return digits[-10:] if len(digits) >= 10 else digits


def _normalize_text(val: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", str(val or "").lower())).strip()


def _connected_components(pairs: List[Tuple[str, str]]) -> List[List[str]]:
    adj: Dict[str, Set[str]] = {}
    for a, b in pairs:
        adj.setdefault(a, set()).add(b)
        adj.setdefault(b, set()).add(a)
    visited: Set[str] = set()
    groups: List[List[str]] = []
    for node in adj:
        if node in visited:
            continue
        comp: List[str] = []
        stack = [node]
        visited.add(node)
        while stack:
            curr = stack.pop()
            comp.append(curr)
            for nxt in adj.get(curr, set()):
                if nxt not in visited:
                    visited.add(nxt)
                    stack.append(nxt)
        if len(comp) >= 2:
            groups.append(sorted(comp))
    return groups


def run_duplicate_detection(
    df_raw: pd.DataFrame,
    canon_to_raw: Dict[str, str],
    reviews_map: Optional[Dict[str, Dict[str, Any]]] = None,
    audit_history: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    if df_raw.empty:
        return {"report": {}, "exact_duplicates": [], "transaction_duplicates": [], "customer_matches": [], "entity_groups": [], "audit_history": []}

    reviews = reviews_map or {}
    mapped_raws = set(canon_to_raw.values())
    target_canons = set(canon_to_raw.keys())
    df = df_raw.copy()
    df.columns = [
        f"{str(c)}_unmapped" if (str(c) in target_canons and str(c) not in mapped_raws) else str(c)
        for c in df.columns
    ]
    rename_map = {raw: canon for canon, raw in canon_to_raw.items() if raw in df.columns}
    df = df.rename(columns=rename_map)
    df = df.loc[:, ~df.columns.duplicated()].copy()
    total_records = int(len(df))

    # LEVEL 1: Exact Duplicate Detection
    exact_mask = df_raw.duplicated(keep="first")
    exact_count = int(exact_mask.sum())
    exact_sample_df = df_raw[df_raw.duplicated(keep=False)].head(60).copy()
    exact_records = [
        {
            str(col): (
                None
                if pd.isna(val)
                else (val.isoformat() if hasattr(val, "isoformat") else (val.item() if hasattr(val, "item") else val))
            )
            for col, val in row.items()
        }
        for _, row in exact_sample_df.iterrows()
    ]

    # LEVEL 2: Transaction Duplicate Detection
    txn_dups: List[Dict[str, Any]] = []
    repeated_invoice_count = 0

    if "Invoice" in df.columns:
        inv_s = df["Invoice"].astype(str).str.strip()
        repeated_invoice_count = int(inv_s.duplicated().sum())
        prod_col = "StockCode" if "StockCode" in df.columns else ("Description" if "Description" in df.columns else None)
        if prod_col:
            sub_df = df.copy()
            sub_df["_inv"] = inv_s
            sub_df["_prod"] = sub_df[prod_col].astype(str).str.strip()
            dup_line_mask = sub_df.duplicated(subset=["_inv", "_prod"], keep=False)
            suspicious_df = sub_df[dup_line_mask].sort_values(["_inv", "_prod"]).head(240)

            if not suspicious_df.empty:
                for (inv_id, prod_id), grp in suspicious_df.groupby(["_inv", "_prod"]):
                    if len(grp) < 2:
                        continue
                    dt_vals = [str(x) for x in grp["InvoiceDate"].dropna().unique().tolist()] if "InvoiceDate" in grp.columns else []
                    cust_vals = [str(x).removesuffix(".0") for x in grp["Customer ID"].dropna().unique().tolist()] if "Customer ID" in grp.columns else []
                    qty_vals = clean_numeric_series(grp["Quantity"]).dropna().tolist() if "Quantity" in grp.columns else []
                    price_vals = clean_numeric_series(grp["Price"]).dropna().tolist() if "Price" in grp.columns else []

                    same_cust = len(set(cust_vals)) <= 1
                    same_qty = len(set(qty_vals)) <= 1
                    same_price = len(set(price_vals)) <= 1
                    txn_dups.append({
                        "invoice_id": str(inv_id),
                        "product_id": str(prod_id),
                        "occurrences": int(len(grp)),
                        "customers": ", ".join(str(x) for x in cust_vals[:3]) if cust_vals else "N/A",
                        "dates": ", ".join(str(x) for x in dt_vals[:2]) if dt_vals else "N/A",
                        "quantities": ", ".join(str(x) for x in qty_vals[:3]) if qty_vals else "N/A",
                        "prices": ", ".join(str(x) for x in price_vals[:3]) if price_vals else "N/A",
                        "consistency": "Identical Line Repeat" if (same_cust and same_qty and same_price) else "Conflicting Attributes",
                        "reason": f"Invoice '{inv_id}' repeats item '{prod_id}' {len(grp)} times.",
                    })
                    if len(txn_dups) >= 50:
                        break

    # LEVEL 3: Customer Entity Resolution (RapidFuzz + Normalization + TF-IDF + Graph Grouping)
    pii_available = {
        "email": bool("Email" in df.columns and df["Email"].notna().any()),
        "phone": bool("Phone" in df.columns and df["Phone"].notna().any()),
        "customer_name": bool("CustomerName" in df.columns and df["CustomerName"].notna().any()),
        "address": bool("Address" in df.columns and df["Address"].notna().any()),
    }
    has_real_pii = bool(any(pii_available.values()))
    customer_matches: List[Dict[str, Any]] = []
    entity_groups: List[Dict[str, Any]] = []

    if has_real_pii and "Customer ID" in df.columns:
        work = df.dropna(subset=["Customer ID"]).copy()
        work["_cid"] = work["Customer ID"].astype(str).str.strip().str.replace(r"\.0$", "", regex=True)
        agg_cols = [c for c in ("Email", "Phone", "CustomerName", "Address", "Country") if c in work.columns]
        profiles = (
            work.groupby("_cid")[agg_cols]
            .agg(lambda s: str(s.dropna().iloc[0]).strip() if not s.dropna().empty else "")
            .reset_index()
        )
        records = profiles.to_dict(orient="records")[:400]

        # Precompute TF-IDF char n-gram vectors across combined normalized identity text
        id_texts = [
            f"{_normalize_email(r.get('Email', ''))} {_normalize_text(r.get('CustomerName', ''))} {_normalize_text(r.get('Address', ''))}".strip()
            for r in records
        ]
        tfidf_sim = None
        if len(records) >= 2 and any(id_texts):
            try:
                vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 4))
                mat = vec.fit_transform(id_texts)
                tfidf_sim = cosine_similarity(mat)
            except ValueError:
                tfidf_sim = None

        seen: Set[Tuple[str, str]] = set()
        for i in range(len(records)):
            a = records[i]
            for j in range(i + 1, len(records)):
                b = records[j]
                cid_a, cid_b = a["_cid"], b["_cid"]
                if cid_a == cid_b or (cid_a, cid_b) in seen:
                    continue

                reasons: List[str] = []
                matching_fields: List[str] = []
                pts: List[float] = []

                if pii_available["email"] and a.get("Email") and b.get("Email"):
                    ne1, ne2 = _normalize_email(a["Email"]), _normalize_email(b["Email"])
                    if ne1 and ne1 == ne2:
                        reasons.append(f"Normalized Email exact match ({ne1})")
                        matching_fields.append("Email")
                        pts.append(55.0)
                    else:
                        es = fuzz.token_sort_ratio(ne1.split("@")[0], ne2.split("@")[0])
                        if es >= 78:
                            reasons.append(f"Email RapidFuzz similarity {es:.0f}%")
                            matching_fields.append("Email")
                            pts.append(es * 0.42)

                if pii_available["phone"] and a.get("Phone") and b.get("Phone"):
                    p1, p2 = _normalize_phone(a["Phone"]), _normalize_phone(b["Phone"])
                    if p1 and p2 and (p1 == p2 or fuzz.ratio(p1, p2) >= 88):
                        reasons.append("Normalized Phone match")
                        matching_fields.append("Phone")
                        pts.append(42.0)

                if pii_available["customer_name"] and a.get("CustomerName") and b.get("CustomerName"):
                    ns = fuzz.token_sort_ratio(_normalize_text(a["CustomerName"]), _normalize_text(b["CustomerName"]))
                    if ns >= 76:
                        reasons.append(f"Name RapidFuzz match {ns:.0f}% ('{a['CustomerName']}' vs '{b['CustomerName']}')")
                        matching_fields.append("CustomerName")
                        pts.append(ns * 0.40)

                if pii_available["address"] and a.get("Address") and b.get("Address"):
                    ads = fuzz.token_set_ratio(_normalize_text(a["Address"]), _normalize_text(b["Address"]))
                    if ads >= 75:
                        reasons.append(f"Address RapidFuzz similarity {ads:.0f}%")
                        matching_fields.append("Address")
                        pts.append(ads * 0.28)

                if tfidf_sim is not None:
                    ts = float(tfidf_sim[i, j] * 100.0)
                    if ts >= 62.0 and reasons:
                        reasons.append(f"TF-IDF profile similarity {ts:.0f}%")
                        pts.append(ts * 0.12)

                if not reasons:
                    continue
                score = round(min(99.5, sum(pts)), 1)
                if score < 45.0:
                    continue

                seen.add((cid_a, cid_b))
                match_id = f"{cid_a}__{cid_b}"
                rev = reviews.get(match_id, {})
                tier = "High" if score >= 80 else ("Medium" if score >= 60 else "Low")
                customer_matches.append({
                    "match_id": match_id,
                    "customer_a": cid_a,
                    "customer_b": cid_b,
                    "matching_fields": matching_fields,
                    "confidence_score": score,
                    "confidence_level": tier,
                    "matching_reasons": " | ".join(reasons),
                    "profile_a": {k: a.get(k) for k in agg_cols},
                    "profile_b": {k: b.get(k) for k in agg_cols},
                    "review_status": rev.get("status", "pending"),
                    "notes": rev.get("notes", ""),
                })

        customer_matches.sort(key=lambda x: x["confidence_score"], reverse=True)
        customer_matches = customer_matches[:50]

        # Graph-based entity grouping (connected components)
        pairs = [(m["customer_a"], m["customer_b"]) for m in customer_matches if m["review_status"] != "rejected"]
        for idx, grp in enumerate(_connected_components(pairs), start=1):
            entity_groups.append({
                "group_id": f"ENTITY_GRP_{idx:02d}",
                "customer_ids": grp,
                "size": len(grp),
            })

    limitation_notice = (
        None
        if has_real_pii
        else (
            "Dataset Limitation (No Customer PII Available): This dataset (like UCI Online Retail II) does not "
            "contain Email, Phone Number, Customer Name, or Street Address. CommerceIQ performs Level 1 (exact row "
            "duplicates) and Level 2 (suspicious repeated invoice-product lines), and strictly refrains from claiming "
            "that distinct Customer IDs represent the same real-world person. Full RapidFuzz + TF-IDF entity resolution "
            "activates automatically when an uploaded dataset includes Email, Phone, Name, or Address."
        )
    )

    report = {
        "total_records": total_records,
        "exact_duplicates": exact_count,
        "repeated_transaction_ids_total": repeated_invoice_count,
        "suspicious_transaction_duplicates": len(txn_dups),
        "possible_customer_matches": len(customer_matches),
        "entity_groups_count": len(entity_groups),
        "pii_fields_present": pii_available,
        "has_real_pii": has_real_pii,
        "limitation_notice": limitation_notice,
        "review_summary": {
            "pending": sum(1 for m in customer_matches if m["review_status"] == "pending"),
            "approved": sum(1 for m in customer_matches if m["review_status"] == "approved"),
            "rejected": sum(1 for m in customer_matches if m["review_status"] == "rejected"),
        },
    }

    return {
        "report": report,
        "exact_duplicates": exact_records,
        "transaction_duplicates": txn_dups,
        "customer_matches": customer_matches,
        "entity_groups": entity_groups,
        "audit_history": audit_history or [],
    }
