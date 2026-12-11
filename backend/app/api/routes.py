"""
CommerceIQ - FastAPI REST API Routes
All workspace routes require authenticated Bearer token and enforce per-user dataset isolation.
"""

import os
from typing import Any, Dict, List, Optional

import pandas as pd
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import Response

from app.analytics.offers_optimizer import optimize_discount_campaign
from app.core.config import BUNDLED_DIR, UPLOAD_DIR
from app.core.security import create_access_token, get_current_user, hash_password, verify_password
from app.schemas.requests import (
    CleanRequest,
    DiscountOptimizeRequest,
    IdentityReviewRequest,
    LoginRequest,
    MappingRequest,
    PredictCustomerRequest,
    SaveConfigRequest,
    SelectDatasetRequest,
    SignupRequest,
    TrainRequest,
)
from app.services.report_exporter import (
    dataframe_to_csv_bytes,
    dataframe_to_excel_bytes,
    report_to_pdf_bytes,
)
from app.services.workspace_service import workspace_manager
from app.utils.database import (
    create_user,
    get_cleaning_history,
    get_consolidation_audit,
    get_prediction_history,
    get_user_by_email,
    get_user_by_id,
    list_saved_configs,
    log_consolidation_audit,
    save_dataset_config,
    upsert_identity_review,
)


router = APIRouter()


@router.get("/health")
def health() -> Dict[str, Any]:
    return {"status": "ok", "service": "CommerceIQ API", "version": "3.0.0"}


# ============================================================
# AUTHENTICATION ROUTES
# ============================================================
@router.post("/auth/signup")
def signup(req: SignupRequest) -> Dict[str, Any]:
    if get_user_by_email(req.email):
        raise HTTPException(status_code=400, detail="An account with this email already exists.")
    try:
        pw_hash = hash_password(req.password)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    user = create_user(req.name, req.email, pw_hash)
    token = create_access_token(user["id"], user["email"], user["name"])
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.post("/auth/login")
def login(req: LoginRequest) -> Dict[str, Any]:
    user = get_user_by_email(req.email)
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    token = create_access_token(user["id"], user["email"], user["name"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user["id"], "name": user["name"], "email": user["email"], "role": user["role"]},
    }


@router.post("/auth/demo")
def demo_login() -> Dict[str, Any]:
    user = get_user_by_email("demo@commerceiq.ai")
    if not user:
        raise HTTPException(status_code=500, detail="Demo account not initialized.")
    token = create_access_token(user["id"], user["email"], user["name"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user["id"], "name": user["name"], "email": user["email"], "role": user["role"]},
    }


@router.get("/auth/me")
def me(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    user = get_user_by_id(current_user["user_id"])
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    return {"user": user}


# ============================================================
# DATASET MANAGEMENT & COLUMN MAPPING (ISOLATED PER USER)
# ============================================================
@router.get("/datasets")
def get_datasets(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    uid = current_user["user_id"]
    ws = workspace_manager.get_workspace(uid)
    return {
        "active": ws.dataset_name,
        "datasets": workspace_manager.list_accessible_datasets(uid),
        "saved_configs": list_saved_configs(uid),
    }


@router.post("/datasets/select")
def select_dataset(req: SelectDatasetRequest, current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    uid = current_user["user_id"]
    ws = workspace_manager.get_workspace(uid)
    fname = os.path.basename(req.filename)
    user_upload = os.path.join(UPLOAD_DIR, f"user_{uid}", fname)
    bundled = os.path.join(BUNDLED_DIR, fname)

    target_path = user_upload if os.path.exists(user_upload) else (bundled if os.path.exists(bundled) else None)
    if not target_path:
        raise HTTPException(status_code=404, detail=f"Dataset '{fname}' not found in your workspace or bundled library.")

    try:
        profile = ws.load_file_from_path(target_path, fname, horizon_days=req.horizon_days)
        return {"message": f"Loaded '{fname}'.", "profile": profile, "overview": ws.get_overview()}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/datasets/upload")
async def upload_dataset(
    file: UploadFile = File(...),
    horizon_days: int = Form(90),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename.")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    uid = current_user["user_id"]
    ws = workspace_manager.get_workspace(uid)
    try:
        profile = ws.load_upload(file.filename, content, horizon_days=horizon_days)
        return {
            "message": f"Uploaded '{file.filename}' to your isolated workspace.",
            "profile": profile,
            "overview": ws.get_overview(),
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/datasets/profile")
def get_dataset_profile(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    return {
        "profile": ws.profile,
        "meta": ws.raw_meta,
        "cleaning_preview": ws.cleaning_preview,
        "cleaning_report": ws.cleaning_report,
    }


@router.post("/datasets/mapping")
def update_mapping(req: MappingRequest, current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    try:
        profile = ws.update_mapping(req.column_mapping)
        return {"message": "Column mapping validated and applied.", "profile": profile, "overview": ws.get_overview()}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/datasets/configs")
def save_config(req: SaveConfigRequest, current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    uid = current_user["user_id"]
    ws = workspace_manager.get_workspace(uid)
    saved = save_dataset_config(
        user_id=uid,
        config_name=req.config_name,
        dataset_name=ws.dataset_name,
        column_mapping=req.column_mapping,
        cleaning_options=req.cleaning_options,
        horizon_days=req.horizon_days,
    )
    return {"message": "Configuration saved.", "config": saved}


# ============================================================
# DATA CLEANING
# ============================================================
@router.get("/cleaning/status")
def get_cleaning_status(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    uid = current_user["user_id"]
    ws = workspace_manager.get_workspace(uid)
    return {
        "dataset_name": ws.dataset_name,
        "preview": ws.cleaning_preview,
        "report": ws.cleaning_report,
        "options": ws.cleaning_options,
        "history": get_cleaning_history(uid, ws.dataset_name),
    }


@router.post("/cleaning/apply")
def apply_cleaning(req: CleanRequest, current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    try:
        report = ws.apply_cleaning(
            remove_exact_duplicates=req.remove_exact_duplicates,
            drop_missing_customer_id=req.drop_missing_customer_id,
            drop_invalid_dates=req.drop_invalid_dates,
            separate_cancellations=req.separate_cancellations,
            remove_invalid_qty_price=req.remove_invalid_qty_price,
            retrain_after=True,
        )
        return {"message": "Data cleaning executed and downstream models refreshed.", "report": report}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# ============================================================
# OVERVIEW, CLV PREDICTION, MODEL PERFORMANCE & SEGMENTATION
# ============================================================
@router.get("/overview")
def overview(
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    segment: str = Query("ALL"),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    return ws.get_overview(date_from=date_from, date_to=date_to, segment=segment)


@router.post("/clv/train")
def train_clv(req: TrainRequest, current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    try:
        perf = ws.train_pipeline(horizon_days=req.horizon_days)
        return {"message": f"Trained Median Baseline, Random Forest, and HistGradientBoosting ({req.horizon_days}d horizon).", "performance": perf}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/clv/models")
def get_clv_models(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    try:
        return ws.get_model_performance()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/clv/customers")
def list_clv_customers(
    search: str = Query(""),
    segment: str = Query("ALL"),
    limit: int = Query(100, ge=1, le=500),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    if ws.customers_df is None:
        return {"customers": [], "total": 0, "horizon_days": ws.horizon_days}
    df = ws.customers_df.copy()
    if search:
        q = search.strip().lower()
        df = df[
            df["Customer ID"].astype(str).str.lower().str.contains(q, na=False)
            | df["country"].astype(str).str.lower().str.contains(q, na=False)
        ]
    if segment and segment != "ALL":
        df = df[df["segment"] == segment]
    df = df.sort_values("predicted_clv", ascending=False)
    total = int(len(df))
    rows = [
        {
            "customer_id": str(r["Customer ID"]),
            "country": str(r.get("country", "")),
            "segment": str(r.get("segment", "")),
            "recency_days": round(float(r["recency_days"]), 1),
            "frequency": int(r["frequency"]),
            "historical_spend": round(float(r["monetary_total"]), 2),
            "avg_order_value": round(float(r["avg_order_value"]), 2),
            "avg_purchase_quantity": round(float(r["avg_purchase_quantity"]), 2),
            "purchase_interval_days": round(float(r["purchase_interval_days"]), 1),
            "predicted_clv": round(float(r["predicted_clv"]), 2),
            "model_used": str(r.get("model_used", "")),
        }
        for _, r in df.head(limit).iterrows()
    ]
    return {
        "customers": rows,
        "total": total,
        "horizon_days": ws.horizon_days,
        "disclaimer": ws.model_bundle["meta"]["disclaimer"] if ws.model_bundle else "",
    }


@router.post("/clv/predict")
def predict_clv(req: PredictCustomerRequest, current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    try:
        return ws.predict_customer(req.customer_id, req.model_name)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/segmentation")
def get_segmentation(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    return {
        "dataset_name": ws.dataset_name,
        "total_customers": ws.segmentation.get("total_customers", 0),
        "summary": ws.segmentation.get("summary", []),
        "scatter": ws.segmentation.get("scatter", []),
        "rules_note": ws.segmentation.get("rules_note", ""),
    }


# ============================================================
# STATISTICAL ANALYSIS, DUPLICATE DETECTION & PCA PATTERNS
# ============================================================
@router.get("/statistics")
def get_statistics(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    return ws.statistics


@router.get("/duplicates")
def get_duplicates(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    uid = current_user["user_id"]
    ws = workspace_manager.get_workspace(uid)
    return ws.duplicates


@router.post("/duplicates/review")
def review_duplicate_match(req: IdentityReviewRequest, current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    uid = current_user["user_id"]
    ws = workspace_manager.get_workspace(uid)
    matches = ws.duplicates.get("customer_matches", [])
    target = next((m for m in matches if m["match_id"] == req.match_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Candidate match not found.")
    upsert_identity_review(
        user_id=uid,
        dataset_name=ws.dataset_name,
        match_id=req.match_id,
        customer_a=target["customer_a"],
        customer_b=target["customer_b"],
        score=target["confidence_score"],
        reason=target["matching_reasons"],
        status=req.status,
        notes=req.notes,
    )
    log_consolidation_audit(
        user_id=uid,
        dataset_name=ws.dataset_name,
        match_id=req.match_id,
        primary_customer_id=target["customer_a"],
        merged_customer_id=target["customer_b"],
        action=f"manual_review_{req.status}",
        notes=req.notes,
    )
    from app.analytics.duplicate_detection import run_duplicate_detection
    from app.utils.database import get_identity_reviews

    reviews = get_identity_reviews(uid, ws.dataset_name)
    audits = get_consolidation_audit(uid, ws.dataset_name)
    ws.duplicates = run_duplicate_detection(ws.df_raw, ws.column_mapping, reviews_map=reviews, audit_history=audits)
    return ws.duplicates


@router.get("/patterns/pca")
def get_pca_patterns(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    return ws.pca_patterns


# ============================================================
# PERSONALIZED OFFERS & DISCOUNT OPTIMIZATION
# ============================================================
@router.get("/offers")
def get_offers(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    return ws.offers


@router.post("/discounts/optimize")
def optimize_discounts(req: DiscountOptimizeRequest, current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    if ws.df_raw is None:
        raise HTTPException(status_code=400, detail="No dataset uploaded. Please upload a dataset in Dataset Management first.")
    if not ws.profile.get("is_valid_for_clv"):
        missing = "; ".join(ws.profile.get("missing_required_fields", []))
        raise HTTPException(status_code=400, detail=f"Dataset columns are not mapped for CLV: {missing}")
    if ws.customers_df is None or ws.customers_df.empty:
        raise HTTPException(status_code=400, detail="Customer CLV predictions are not ready. Run Data Cleaning & CLV training first.")
    try:
        res = optimize_discount_campaign(
            ws.customers_df,
            total_budget=req.total_budget,
            max_discount_pct=req.max_discount_pct,
            min_purchase_amount=req.min_purchase_amount,
            discount_options=req.discount_options,
            assumed_margin_pct=req.assumed_margin_pct,
            assumed_uplift_pct=req.assumed_uplift_pct,
            max_discount_per_customer=req.max_discount_per_customer,
            target_segments=req.target_segments,
            target_customer_ids=req.target_customer_ids,
        )
        ws.last_discount_opt = res
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# ============================================================
# REPORTS (CSV, EXCEL, PDF)
# ============================================================
def _build_report_payload(ws, report_type: str):
    if report_type == "dataset_summary":
        df = pd.DataFrame(ws.profile.get("column_profiles", []))
        lines = [
            f"Dataset: {ws.dataset_name}",
            f"Rows: {ws.profile.get('rows', 0)} | Columns: {ws.profile.get('columns', 0)}",
            f"Exact Duplicate Rows: {ws.profile.get('exact_duplicate_rows', 0)}",
        ]
        return "Dataset Summary Report", df, lines
    if report_type == "data_quality":
        df = pd.DataFrame(ws.cleaning_report.get("operations_applied", []))
        if df.empty:
            df = pd.DataFrame([{"step": "No removals required", "removed": 0, "detail": "Clean dataset"}])
        lines = [
            f"Original Rows: {ws.cleaning_report.get('original_rows', 0)} | Cleaned Rows: {ws.cleaning_report.get('cleaned_rows', 0)}",
            f"Quality Score Before -> After: {ws.cleaning_report.get('quality_score_before', 0)} -> {ws.cleaning_report.get('quality_score_after', 0)}",
            f"Returns/Cancellations Isolated: {ws.cleaning_report.get('returns_and_cancellations_count', 0)}",
        ]
        return "Data Quality & Cleaning Report", df, lines
    if report_type == "duplicate_detection":
        rep = ws.duplicates.get("report", {})
        ex = ws.duplicates.get("exact_duplicates", [])
        df = pd.DataFrame(ex) if ex else pd.DataFrame(ws.duplicates.get("transaction_duplicates", []))
        if df.empty:
            df = pd.DataFrame([rep])
        lines = [
            f"Total Records: {rep.get('total_records', 0)} | Exact Duplicates: {rep.get('exact_duplicates', 0)}",
            f"Suspicious Transaction Duplicates: {rep.get('suspicious_transaction_duplicates', 0)}",
            f"Possible Customer Matches: {rep.get('possible_customer_matches', 0)}",
        ]
        return "Duplicate Detection Report", df, lines
    if report_type == "clv_predictions":
        cols = ["Customer ID", "country", "segment", "recency_days", "frequency", "monetary_total", "avg_order_value", "predicted_clv", "model_used"]
        df = ws.customers_df[[c for c in cols if c in ws.customers_df.columns]].copy() if ws.customers_df is not None else pd.DataFrame()
        lines = [
            f"Total Customers Scored: {len(df)}",
            f"Horizon: {ws.horizon_days} days | Best Model: {ws.model_bundle.get('best_model_name') if ws.model_bundle else 'N/A'}",
        ]
        return "Customer Lifetime Value Predictions", df, lines
    if report_type == "model_evaluation":
        df = pd.DataFrame(ws.model_bundle.get("metrics", [])) if ws.model_bundle else pd.DataFrame()
        meta = ws.model_bundle.get("meta", {}) if ws.model_bundle else {}
        lines = [
            f"Best Performing Model: {ws.model_bundle.get('best_model_name') if ws.model_bundle else 'N/A'}",
            f"Validation Mode: {meta.get('validation_mode', 'N/A')}",
            f"Observation Window: {meta.get('observation_window', 'N/A')}",
        ]
        return "ML Model Evaluation Report", df, lines
    if report_type == "customer_segmentation":
        df = pd.DataFrame(ws.segmentation.get("summary", []))
        lines = [
            f"Total Customers Segmented: {ws.segmentation.get('total_customers', 0)}",
            ws.segmentation.get("rules_note", ""),
        ]
        return "Customer Segmentation Report", df, lines
    if report_type == "pca_analysis":
        df = pd.DataFrame(ws.pca_patterns.get("product_groups", []))
        lines = [
            ws.pca_patterns.get("grouping_explanation", ""),
            f"Matrix Shape: {ws.pca_patterns.get('matrix_shape', {})}",
        ]
        return "PCA & Purchase Pattern Report", df, lines
    if report_type == "personalized_offers":
        df = pd.DataFrame(ws.offers.get("offers", []))
        lines = [
            f"Total Customers Evaluated: {ws.offers.get('total_customers', 0)}",
            ws.offers.get("governance_note", ""),
        ]
        return "Personalized Offer Recommendations", df, lines
    if report_type == "discount_optimization":
        if not ws.last_discount_opt:
            raise HTTPException(status_code=400, detail="Run Discount Optimization before exporting its report.")
        rows_for_export = ws.last_discount_opt.get("export_customers") or ws.last_discount_opt.get("selected_customers", [])
        df = pd.DataFrame(rows_for_export)
        sm = ws.last_discount_opt.get("summary", {})
        lines = [
            f"Method: {ws.last_discount_opt.get('optimization_method', 'N/A')}",
            f"Budget: {sm.get('total_budget', 0)} | Estimated Cost: {sm.get('estimated_campaign_cost', 0)} | Utilization: {sm.get('budget_utilization_pct', 0)}%",
            f"Scenario Expected Revenue: {sm.get('scenario_expected_revenue', 0)} | Expected Profit: {sm.get('scenario_expected_profit', 0)}",
        ]
        return "Discount Optimization Allocation", df, lines
    raise HTTPException(status_code=400, detail=f"Unknown report_type '{report_type}'.")


@router.get("/reports/download")
def download_report(
    report_type: str = Query(...),
    format: str = Query("csv", pattern="^(csv|xlsx|pdf)$"),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Response:
    ws = workspace_manager.get_workspace(current_user["user_id"])
    title, df, lines = _build_report_payload(ws, report_type)
    fname_base = f"commerceiq_{report_type}"

    if format == "csv":
        data = dataframe_to_csv_bytes(df)
        return Response(
            content=data,
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename={fname_base}.csv"},
        )
    if format == "xlsx":
        data = dataframe_to_excel_bytes(df, sheet_name=report_type, summary_dict={"Title": title, "Dataset": ws.dataset_name})
        return Response(
            content=data,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={fname_base}.xlsx"},
        )
    data = report_to_pdf_bytes(title, ws.dataset_name, lines, df)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={fname_base}.pdf"},
    )
