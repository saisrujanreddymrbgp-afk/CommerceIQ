"""
CommerceIQ - Universal Dataset Ingestion & Intelligent Column Mapping
Supports CSV, XLSX/XLS (single or multi-sheet), and ZIP archives containing datasets.
"""

import io
import os
import re
import zipfile
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd


CANONICAL_FIELDS: List[Dict[str, Any]] = [
    {"key": "Customer ID", "label": "Customer ID", "required_for_clv": True},
    {"key": "Invoice", "label": "Invoice / Transaction ID", "required_for_clv": False},
    {"key": "InvoiceDate", "label": "Invoice / Transaction Date", "required_for_clv": True},
    {"key": "StockCode", "label": "Product ID / SKU", "required_for_clv": False},
    {"key": "Description", "label": "Product Description", "required_for_clv": False},
    {"key": "Quantity", "label": "Quantity", "required_for_clv": False},
    {"key": "Price", "label": "Unit Price", "required_for_clv": False},
    {"key": "OrderAmount", "label": "Revenue / Sales Amount", "required_for_clv": True},
    {"key": "Country", "label": "Country", "required_for_clv": False},
    {"key": "ProductCategory", "label": "Category", "required_for_clv": False},
    {"key": "Email", "label": "Email", "required_for_clv": False},
    {"key": "Phone", "label": "Phone Number", "required_for_clv": False},
    {"key": "CustomerName", "label": "Customer Name", "required_for_clv": False},
    {"key": "Address", "label": "Address", "required_for_clv": False},
]

CANONICAL_ALIASES: Dict[str, str] = {
    "customerid": "Customer ID", "custid": "Customer ID", "clientid": "Customer ID",
    "buyerid": "Customer ID", "userid": "Customer ID", "accountid": "Customer ID",
    "memberid": "Customer ID", "customercode": "Customer ID",
    "invoice": "Invoice", "invoiceno": "Invoice", "invoicenumber": "Invoice",
    "orderid": "Invoice", "orderno": "Invoice", "transactionid": "Invoice",
    "txnid": "Invoice", "transid": "Invoice", "receiptno": "Invoice",
    "invoicedate": "InvoiceDate", "orderdate": "InvoiceDate", "transactiondate": "InvoiceDate",
    "date": "InvoiceDate", "purchasedate": "InvoiceDate", "txndate": "InvoiceDate",
    "timestamp": "InvoiceDate", "createdat": "InvoiceDate",
    "stockcode": "StockCode", "sku": "StockCode", "productid": "StockCode",
    "productcode": "StockCode", "itemid": "StockCode", "itemcode": "StockCode",
    "description": "Description", "productdescription": "Description", "productname": "Description",
    "itemname": "Description", "itemdescription": "Description", "title": "Description",
    "quantity": "Quantity", "qty": "Quantity", "units": "Quantity", "itemqty": "Quantity",
    "price": "Price", "unitprice": "Price", "sellingprice": "Price", "retailprice": "Price",
    "itemprice": "Price", "mrp": "Price", "discountedprice": "Price",
    "orderamount": "OrderAmount", "amount": "OrderAmount", "totalamount": "OrderAmount",
    "revenue": "OrderAmount", "sales": "OrderAmount", "salesamount": "OrderAmount",
    "linetotal": "OrderAmount", "totalspent": "OrderAmount", "totalprice": "OrderAmount",
    "total": "OrderAmount", "netamount": "OrderAmount",
    "country": "Country", "shipcountry": "Country", "region": "Country", "market": "Country",
    "category": "ProductCategory", "productcategory": "ProductCategory", "department": "ProductCategory",
    "subcategory": "ProductCategory", "productcategorytree": "ProductCategory",
    "email": "Email", "emailaddress": "Email", "customeremail": "Email",
    "phone": "Phone", "phonenumber": "Phone", "mobile": "Phone", "contactnumber": "Phone",
    "customername": "CustomerName", "fullname": "CustomerName", "buyername": "CustomerName", "name": "CustomerName",
    "address": "Address", "shippingaddress": "Address", "billingaddress": "Address",
}


def _clean_key(col: Any) -> str:
    return re.sub(r"[^a-z0-9]", "", str(col).lstrip("\ufeff").strip().lower())


def clean_numeric_series(series: pd.Series) -> pd.Series:
    if pd.api.types.is_numeric_dtype(series):
        return pd.to_numeric(series, errors="coerce")
    cleaned = (
        series.astype(str)
        .str.replace(r"[₹$€£¥,\s]", "", regex=True)
        .str.replace(r"^\((.+)\)$", r"-\1", regex=True)
        .str.strip()
    )
    return pd.to_numeric(cleaned, errors="coerce")


def _deduplicate_columns(df: pd.DataFrame) -> pd.DataFrame:
    seen: Dict[str, int] = {}
    new_cols: List[str] = []
    for c in df.columns:
        name = str(c).strip() or "unnamed_col"
        if name in seen:
            seen[name] += 1
            new_cols.append(f"{name}_{seen[name]}")
        else:
            seen[name] = 1
            new_cols.append(name)
    out = df.copy()
    out.columns = new_cols
    return out


def read_dataset_bytes(filename: str, content: bytes) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    ext = os.path.splitext(filename.lower())[1]
    meta: Dict[str, Any] = {"source_file": filename, "file_type": ext, "sheets_loaded": []}

    if ext == ".zip":
        with zipfile.ZipFile(io.BytesIO(content)) as zf:
            candidates = [
                n for n in zf.namelist()
                if not n.startswith("__MACOSX")
                and not os.path.basename(n).startswith("._")
                and os.path.splitext(n.lower())[1] in {".csv", ".xlsx", ".xls"}
            ]
            if not candidates:
                raise ValueError("ZIP archive contains no CSV or Excel files.")
            candidates.sort(key=lambda n: zf.getinfo(n).file_size, reverse=True)
            chosen = candidates[0]
            meta["extracted_file"] = chosen
            df, inner_meta = read_dataset_bytes(chosen, zf.read(chosen))
            meta.update({k: v for k, v in inner_meta.items() if k != "source_file"})
            return df, meta

    if ext in {".xlsx", ".xls"}:
        xl = pd.ExcelFile(io.BytesIO(content))
        frames: List[pd.DataFrame] = []
        for sheet in xl.sheet_names:
            if sheet.lower() in {"summary", "readme", "metadata", "dictionary"} and len(xl.sheet_names) > 1:
                continue
            sdf = xl.parse(sheet)
            if not sdf.empty and len(sdf.columns) >= 2:
                frames.append(sdf)
                meta["sheets_loaded"].append(sheet)
        if not frames:
            raise ValueError("Excel file has no non-empty tabular sheets.")
        return _deduplicate_columns(pd.concat(frames, ignore_index=True)), meta

    if ext in {".csv", ".tsv", ".txt"}:
        last_err = None
        for enc in ("utf-8-sig", "utf-8", "latin-1", "cp1252"):
            try:
                if ext == ".csv":
                    df = pd.read_csv(io.BytesIO(content), encoding=enc, low_memory=False, on_bad_lines="skip")
                    if len(df.columns) > 1:
                        meta["encoding"] = enc
                        return _deduplicate_columns(df), meta
                df = pd.read_csv(io.BytesIO(content), encoding=enc, sep=None, engine="python", on_bad_lines="skip")
                meta["encoding"] = enc
                return _deduplicate_columns(df), meta
            except Exception as exc:
                last_err = exc
        raise ValueError(f"Could not parse CSV file: {last_err}")

    raise ValueError(f"Unsupported file format '{ext}'. Allowed: .csv, .xlsx, .xls, .zip")


def read_dataset_path(filepath: str) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    with open(filepath, "rb") as f:
        return read_dataset_bytes(os.path.basename(filepath), f.read())


def suggest_column_mapping(
    df: pd.DataFrame,
    user_overrides: Optional[Dict[str, str]] = None,
) -> Tuple[Dict[str, str], List[str]]:
    """
    Returns (canonical_role -> raw_col_name, diagnostics).
    Supports overrides from the UI where canonical_role maps to raw_col (or raw_col -> canonical_role).
    """
    canon_to_raw: Dict[str, str] = {}
    used_raw = set()
    diagnostics: List[str] = []
    raw_cols = [str(c) for c in df.columns]

    # 1. User overrides (canonical_role -> raw_col)
    if user_overrides:
        valid_canon = {f["key"] for f in CANONICAL_FIELDS}
        for k, v in user_overrides.items():
            if not v or v in {"auto", "__unmapped__"}:
                continue
            if k in valid_canon and v in raw_cols and v not in used_raw:
                canon_to_raw[k] = v
                used_raw.add(v)
            elif v in valid_canon and k in raw_cols and k not in used_raw:
                canon_to_raw[v] = k
                used_raw.add(k)

    # 2. Alias matching
    for raw in raw_cols:
        if raw in used_raw:
            continue
        ck = _clean_key(raw)
        if ck in CANONICAL_ALIASES:
            role = CANONICAL_ALIASES[ck]
            if role not in canon_to_raw:
                canon_to_raw[role] = raw
                used_raw.add(raw)

    # 3. Heuristic matching for unmapped core roles
    remaining = [c for c in raw_cols if c not in used_raw]
    if "InvoiceDate" not in canon_to_raw:
        for col in remaining:
            sample = df[col].dropna().head(30)
            if sample.empty:
                continue
            if any(k in _clean_key(col) for k in ("date", "time", "day", "dt")) or df[col].dtype == object:
                parsed = pd.to_datetime(sample, errors="coerce")
                if parsed.notna().mean() >= 0.7:
                    canon_to_raw["InvoiceDate"] = col
                    used_raw.add(col)
                    diagnostics.append(f"Auto-detected datetime column '{col}' as InvoiceDate.")
                    break

    remaining = [c for c in raw_cols if c not in used_raw]
    if "Customer ID" not in canon_to_raw:
        for col in remaining:
            if any(k in _clean_key(col) for k in ("cust", "client", "buyer", "user", "member", "account")):
                canon_to_raw["Customer ID"] = col
                used_raw.add(col)
                diagnostics.append(f"Auto-detected '{col}' as Customer ID.")
                break

    remaining = [c for c in raw_cols if c not in used_raw]
    if "OrderAmount" not in canon_to_raw and "Price" not in canon_to_raw:
        for col in remaining:
            ck = _clean_key(col)
            if any(k in ck for k in ("amount", "amt", "rev", "sales", "spend", "val", "price", "total")):
                nums = clean_numeric_series(df[col].head(40))
                if nums.notna().mean() >= 0.6:
                    role = "Price" if "price" in ck else "OrderAmount"
                    canon_to_raw[role] = col
                    used_raw.add(col)
                    diagnostics.append(f"Auto-detected numeric column '{col}' as {role}.")
                    break

    return canon_to_raw, diagnostics


def validate_mapping_and_profile(
    df_raw: pd.DataFrame,
    dataset_name: str,
    user_overrides: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    canon_to_raw, diagnostics = suggest_column_mapping(df_raw, user_overrides)

    has_customer = "Customer ID" in canon_to_raw
    has_date = "InvoiceDate" in canon_to_raw
    has_revenue = ("OrderAmount" in canon_to_raw) or ("Quantity" in canon_to_raw and "Price" in canon_to_raw) or ("Price" in canon_to_raw)

    missing_required: List[str] = []
    if not has_customer:
        missing_required.append("Customer ID (needed to group longitudinal customer purchase history)")
    if not has_date:
        missing_required.append("Invoice / Transaction Date (needed for Recency and temporal CLV windows)")
    if not has_revenue:
        missing_required.append("Revenue / Sales Amount (or Quantity + Unit Price to compute Revenue = Quantity × Unit Price)")

    derived_revenue_note = None
    if "OrderAmount" not in canon_to_raw and "Quantity" in canon_to_raw and "Price" in canon_to_raw:
        derived_revenue_note = f"Revenue will be calculated automatically as `{canon_to_raw['Quantity']}` × `{canon_to_raw['Price']}`."

    col_profiles = []
    for col in df_raw.columns:
        s = df_raw[col]
        col_profiles.append({
            "column": str(col),
            "dtype": str(s.dtype),
            "missing_count": int(s.isna().sum()),
            "missing_pct": round(float(s.isna().mean() * 100), 2),
            "unique_count": int(s.nunique(dropna=True)),
            "sample_value": str(s.dropna().iloc[0])[:60] if not s.dropna().empty else "—",
        })

    exact_dups = int(df_raw.duplicated().sum())
    inv_col = canon_to_raw.get("Invoice")
    dup_txn_ids = int(df_raw[inv_col].duplicated().sum()) if inv_col and inv_col in df_raw.columns else 0

    preview_df = df_raw.head(20).copy()
    preview_rows = [
        {
            str(col): (
                None
                if pd.isna(val)
                else (val.isoformat() if hasattr(val, "isoformat") else (val.item() if hasattr(val, "item") else val))
            )
            for col, val in row.items()
        }
        for _, row in preview_df.iterrows()
    ]

    return {
        "dataset_name": dataset_name,
        "rows": int(len(df_raw)),
        "columns": int(len(df_raw.columns)),
        "column_names": [str(c) for c in df_raw.columns],
        "canonical_fields": CANONICAL_FIELDS,
        "suggested_mapping": canon_to_raw,
        "diagnostics": diagnostics,
        "derived_revenue_note": derived_revenue_note,
        "is_valid_for_clv": len(missing_required) == 0,
        "missing_required_fields": missing_required,
        "exact_duplicate_rows": exact_dups,
        "repeated_transaction_ids": dup_txn_ids,
        "total_missing_cells": int(df_raw.isna().sum().sum()),
        "column_profiles": col_profiles,
        "preview": preview_rows,
    }
