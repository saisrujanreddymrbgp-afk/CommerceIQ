"""
CommerceIQ - Per-User Isolated Workspace Orchestration Service
Ensures every authenticated user's uploaded datasets, mappings, cleaning logs,
trained models, and reviews are strictly isolated.
"""

import os
import threading
from typing import Any, Dict, List, Optional

import pandas as pd

from app.analytics.duplicate_detection import run_duplicate_detection
from app.analytics.offers_optimizer import generate_personalized_offers, optimize_discount_campaign
from app.analytics.pca_patterns import run_pca_purchase_analysis
from app.analytics.segmentation import segment_customers_rfm_clv
from app.analytics.statistics import run_statistical_analysis
from app.core.config import ALLOWED_EXTENSIONS, BUNDLED_DIR, MAX_UPLOAD_BYTES, UPLOAD_DIR
from app.core.security import hash_password
from app.ml.cleaning import apply_cleaning_pipeline, inspect_cleaning_issues
from app.ml.clv_engine import prepare_clv_modeling_data, score_customers, train_clv_models
from app.ml.ingestion import read_dataset_bytes, read_dataset_path, suggest_column_mapping, validate_mapping_and_profile
from app.utils.database import (
    create_user,
    get_cleaning_history,
    get_identity_reviews,
    get_prediction_history,
    get_user_by_email,
    get_user_by_id,
    init_db,
    list_saved_configs,
    list_user_datasets,
    log_cleaning_run,
    log_prediction,
    register_user_dataset,
    save_dataset_config,
    set_user_active_dataset,
    upsert_identity_review,
)


class UserWorkspace:
    def __init__(self, user_id: int) -> None:
        self.user_id = user_id
        self.dataset_name: str = ""
        self.file_path: str = ""
        self.raw_meta: Dict[str, Any] = {}
        self.df_raw: Optional[pd.DataFrame] = None
        self.column_mapping: Dict[str, str] = {}
        self.profile: Dict[str, Any] = {}

        self.cleaning_preview: Dict[str, Any] = {}
        self.df_clean: Optional[pd.DataFrame] = None
        self.df_returns: Optional[pd.DataFrame] = None
        self.cleaning_report: Dict[str, Any] = {}
        self.cleaning_options: Dict[str, Any] = {
            "remove_exact_duplicates": True,
            "drop_missing_customer_id": True,
            "drop_invalid_dates": True,
            "separate_cancellations": True,
            "remove_invalid_qty_price": True,
        }

        self.horizon_days: int = 90
        self.clv_data: Dict[str, Any] = {}
        self.model_bundle: Optional[Dict[str, Any]] = None
        self.customers_df: Optional[pd.DataFrame] = None
        self.segmentation: Dict[str, Any] = {}
        self.statistics: Dict[str, Any] = {}
        self.duplicates: Dict[str, Any] = {}
        self.pca_patterns: Dict[str, Any] = {}
        self.offers: Dict[str, Any] = {}
        self.last_discount_opt: Dict[str, Any] = {}

    def load_file_from_path(self, filepath: str, dataset_name: str, horizon_days: int = 90) -> Dict[str, Any]:
        df_raw, meta = read_dataset_path(filepath)
        set_user_active_dataset(self.user_id, filepath)
        return self._initialize_from_df(df_raw, dataset_name, filepath, meta, horizon_days=horizon_days)

    def load_upload(self, filename: str, content: bytes, horizon_days: int = 90) -> Dict[str, Any]:
        ext = os.path.splitext(filename.lower())[1]
        if ext not in ALLOWED_EXTENSIONS:
            raise ValueError(f"Unsupported file type '{ext}'. Allowed: CSV, XLSX, XLS, ZIP.")
        if len(content) > MAX_UPLOAD_BYTES:
            raise ValueError(f"File exceeds maximum allowed size ({MAX_UPLOAD_BYTES // (1024 * 1024)} MB).")

        user_dir = os.path.join(UPLOAD_DIR, f"user_{self.user_id}")
        os.makedirs(user_dir, exist_ok=True)
        safe_name = os.path.basename(filename)
        save_path = os.path.join(user_dir, safe_name)
        with open(save_path, "wb") as f:
            f.write(content)

        df_raw, meta = read_dataset_bytes(safe_name, content)
        register_user_dataset(self.user_id, safe_name, save_path, "uploaded", len(content))
        set_user_active_dataset(self.user_id, save_path)
        return self._initialize_from_df(df_raw, safe_name, save_path, meta, horizon_days=horizon_days)

    def _initialize_from_df(
        self,
        df_raw: pd.DataFrame,
        dataset_name: str,
        filepath: str,
        meta: Dict[str, Any],
        column_overrides: Optional[Dict[str, str]] = None,
        horizon_days: int = 90,
    ) -> Dict[str, Any]:
        self.dataset_name = dataset_name
        self.file_path = filepath
        self.raw_meta = meta
        self.df_raw = df_raw
        self.horizon_days = horizon_days

        self.profile = validate_mapping_and_profile(df_raw, dataset_name, column_overrides)
        self.column_mapping = self.profile["suggested_mapping"]
        self.cleaning_preview = inspect_cleaning_issues(df_raw, self.column_mapping)

        # Reset downstream state if mapping is invalid until user maps columns
        if not self.profile["is_valid_for_clv"]:
            self.df_clean = None
            self.customers_df = None
            self.model_bundle = None
            return self.profile

        self.apply_cleaning(**self.cleaning_options, retrain_after=True)
        return self.profile

    def update_mapping(self, new_mapping: Dict[str, str]) -> Dict[str, Any]:
        if self.df_raw is None:
            raise ValueError("No dataset loaded in workspace.")
        self.profile = validate_mapping_and_profile(self.df_raw, self.dataset_name, new_mapping)
        self.column_mapping = self.profile["suggested_mapping"]
        self.cleaning_preview = inspect_cleaning_issues(self.df_raw, self.column_mapping)

        if self.profile["is_valid_for_clv"]:
            self.apply_cleaning(**self.cleaning_options, retrain_after=True)
        return self.profile

    def apply_cleaning(
        self,
        remove_exact_duplicates: bool = True,
        drop_missing_customer_id: bool = True,
        drop_invalid_dates: bool = True,
        separate_cancellations: bool = True,
        remove_invalid_qty_price: bool = True,
        retrain_after: bool = True,
    ) -> Dict[str, Any]:
        if self.df_raw is None:
            raise ValueError("No dataset loaded.")
        if not self.profile.get("is_valid_for_clv"):
            raise ValueError("Missing required column mappings for CLV analysis: " + "; ".join(self.profile.get("missing_required_fields", [])))

        self.cleaning_options = {
            "remove_exact_duplicates": remove_exact_duplicates,
            "drop_missing_customer_id": drop_missing_customer_id,
            "drop_invalid_dates": drop_invalid_dates,
            "separate_cancellations": separate_cancellations,
            "remove_invalid_qty_price": remove_invalid_qty_price,
        }

        df_clean, df_returns, report = apply_cleaning_pipeline(
            self.df_raw,
            self.column_mapping,
            **self.cleaning_options,
        )
        self.df_clean = df_clean
        self.df_returns = df_returns
        self.cleaning_report = report

        log_cleaning_run(
            user_id=self.user_id,
            dataset_name=self.dataset_name,
            raw_rows=report["original_rows"],
            clean_rows=report["cleaned_rows"],
            removed_rows=report["removed_rows"],
            quality_score=report["quality_score_after"],
            operations=report["operations_applied"],
        )

        # Level 1-4 duplicate inspection on raw dataset
        reviews = get_identity_reviews(self.user_id, self.dataset_name)
        self.duplicates = run_duplicate_detection(self.df_raw, self.column_mapping, reviews_map=reviews)

        if retrain_after and not df_clean.empty:
            self.train_pipeline(horizon_days=self.horizon_days)

        return report

    def train_pipeline(self, horizon_days: int = 90) -> Dict[str, Any]:
        if self.df_clean is None or self.df_clean.empty:
            raise ValueError("Cleaned dataset is empty. Clean a valid dataset first.")

        self.horizon_days = horizon_days
        self.clv_data = prepare_clv_modeling_data(self.df_clean, self.df_returns, horizon_days=horizon_days)
        model_fname = f"clv_user_{self.user_id}.joblib"
        self.model_bundle = train_clv_models(self.clv_data, model_fname)

        scored = score_customers(self.model_bundle, self.clv_data["full_features"])
        self.segmentation = segment_customers_rfm_clv(scored)
        self.customers_df = self.segmentation["segmented_df"]

        self.statistics = run_statistical_analysis(self.customers_df)
        self.pca_patterns = run_pca_purchase_analysis(self.df_clean, self.customers_df)
        self.offers = generate_personalized_offers(self.customers_df, self.df_clean)
        try:
            self.last_discount_opt = optimize_discount_campaign(self.customers_df)
        except Exception:
            self.last_discount_opt = {}

        return self.get_model_performance()

    def get_model_performance(self) -> Dict[str, Any]:
        if not self.model_bundle:
            raise ValueError("No trained model available yet.")
        return {
            "dataset_name": self.dataset_name,
            "best_model_name": self.model_bundle["best_model_name"],
            "metrics": self.model_bundle["metrics"],
            "target_transform_comparison": self.model_bundle.get("target_transform_comparison", []),
            "rolling_validation": self.model_bundle.get("rolling_validation", []),
            "feature_importance": self.model_bundle["feature_importance"],
            "actual_vs_predicted": self.model_bundle["actual_vs_predicted"],
            "meta": self.model_bundle["meta"],
        }

    def get_overview(
        self,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        segment: str = "ALL",
    ) -> Dict[str, Any]:
        if self.df_clean is None or self.customers_df is None:
            return {
                "ready": False,
                "dataset_name": self.dataset_name,
                "missing_required_fields": self.profile.get("missing_required_fields", []),
            }

        df_tx = self.df_clean
        if date_from:
            df_tx = df_tx[df_tx["InvoiceDate"] >= pd.to_datetime(date_from)]
        if date_to:
            df_tx = df_tx[df_tx["InvoiceDate"] <= pd.to_datetime(date_to) + pd.Timedelta(days=1)]

        cust_df = self.customers_df
        if segment and segment != "ALL":
            cust_df = cust_df[cust_df["segment"] == segment]
            df_tx = df_tx[df_tx["Customer ID"].isin(cust_df["Customer ID"])]

        total_customers = int(len(cust_df))
        total_txns = int(df_tx["Invoice"].nunique()) if not df_tx.empty else 0
        total_rev = round(float(df_tx["OrderAmount"].sum()), 2) if not df_tx.empty else 0.0
        aov = round(total_rev / max(total_txns, 1), 2)
        avg_clv = round(float(cust_df["predicted_clv"].mean()), 2) if not cust_df.empty else 0.0
        dup_count = int(self.duplicates.get("report", {}).get("exact_duplicates", 0))

        # Monthly revenue trend from filtered transactions
        rev_trend: List[Dict[str, Any]] = []
        if not df_tx.empty:
            tmp = df_tx.copy()
            tmp["Month"] = pd.to_datetime(tmp["InvoiceDate"]).dt.to_period("M").astype(str)
            m_agg = (
                tmp.groupby("Month", as_index=False)
                .agg(revenue=("OrderAmount", "sum"), transactions=("Invoice", "nunique"))
                .sort_values("Month")
            )
            rev_trend = [
                {"month": str(r["Month"]), "revenue": round(float(r["revenue"]), 2), "transactions": int(r["transactions"])}
                for _, r in m_agg.iterrows()
            ]

        top_customers = (
            cust_df.sort_values("predicted_clv", ascending=False)
            .head(10)[["Customer ID", "segment", "frequency", "monetary_total", "predicted_clv"]]
            .to_dict(orient="records")
            if not cust_df.empty
            else []
        )
        top_customers = [
            {
                "customer_id": str(c["Customer ID"]),
                "segment": str(c["segment"]),
                "frequency": int(c["frequency"]),
                "historical_spend": round(float(c["monetary_total"]), 2),
                "predicted_clv": round(float(c["predicted_clv"]), 2),
            }
            for c in top_customers
        ]

        return {
            "ready": True,
            "dataset_name": self.dataset_name,
            "kpis": {
                "total_customers": total_customers,
                "total_transactions": total_txns,
                "total_revenue": total_rev,
                "average_order_value": aov,
                "average_predicted_clv": avg_clv,
                "duplicate_records": dup_count,
            },
            "revenue_trend": rev_trend,
            "segment_distribution": self.segmentation.get("summary", []),
            "clv_distribution": self.statistics.get("clv_histogram", []),
            "top_customers": top_customers,
            "model_comparison": self.model_bundle.get("metrics", []) if self.model_bundle else [],
            "best_model": self.model_bundle.get("best_model_name") if self.model_bundle else None,
            "product_groups": self.pca_patterns.get("product_groups", [])[:8],
            "discount_summary": self.last_discount_opt.get("summary", {}),
            "meta": self.model_bundle.get("meta", {}) if self.model_bundle else {},
        }

    def predict_customer(self, customer_id: str, model_name: Optional[str] = None) -> Dict[str, Any]:
        if self.customers_df is None or self.df_clean is None or not self.model_bundle:
            raise ValueError("CLV model is not trained yet.")
        sub = self.customers_df[self.customers_df["Customer ID"].astype(str) == str(customer_id)]
        if sub.empty:
            raise KeyError(f"Customer '{customer_id}' not found.")

        scored_row = score_customers(self.model_bundle, sub, model_name=model_name).iloc[0]
        pred_val = round(float(scored_row["predicted_clv"]), 2)
        hist_val = round(float(scored_row["monetary_total"]), 2)
        used = str(scored_row["model_used"])

        log_prediction(
            user_id=self.user_id,
            dataset_name=self.dataset_name,
            customer_id=str(customer_id),
            historical_spend=hist_val,
            predicted_clv=pred_val,
            horizon_days=self.horizon_days,
            model_used=used,
        )

        txns = (
            self.df_clean[self.df_clean["Customer ID"].astype(str) == str(customer_id)]
            .sort_values("InvoiceDate", ascending=False)
            .head(30)
        )
        history = [
            {
                "invoice": str(t["Invoice"]),
                "date": str(t["InvoiceDate"])[:19],
                "product_id": str(t["StockCode"]),
                "description": str(t["Description"]),
                "quantity": float(t["Quantity"]),
                "unit_price": round(float(t["Price"]), 2),
                "revenue": round(float(t["OrderAmount"]), 2),
            }
            for _, t in txns.iterrows()
        ]

        return {
            "customer_id": str(customer_id),
            "segment": str(scored_row.get("segment", "")),
            "country": str(scored_row.get("country", "")),
            "historical_spend": hist_val,
            "predicted_clv": pred_val,
            "horizon_days": self.horizon_days,
            "model_used": used,
            "features": {
                "recency_days": round(float(scored_row["recency_days"]), 1),
                "frequency": int(scored_row["frequency"]),
                "avg_order_value": round(float(scored_row["avg_order_value"]), 2),
                "avg_purchase_quantity": round(float(scored_row["avg_purchase_quantity"]), 2),
                "purchase_interval_days": round(float(scored_row["purchase_interval_days"]), 1),
                "unique_products": int(scored_row["unique_products"]),
                "tenure_days": round(float(scored_row["tenure_days"]), 1),
                "historical_returns_ratio": round(float(scored_row.get("historical_returns_ratio", 0.0)) * 100, 1),
                "purchase_trend": round(float(scored_row.get("purchase_trend", 0.0)), 2),
                "active_months": int(scored_row.get("active_months", 1)),
            },
            "purchase_history": history,
            "disclaimer": self.model_bundle["meta"]["disclaimer"],
            "poor_performance_warning": self.model_bundle["meta"].get("poor_performance_warning"),
        }


class WorkspaceManager:
    def __init__(self) -> None:
        self._workspaces: Dict[int, UserWorkspace] = {}
        self._locks: Dict[int, threading.Lock] = {}
        self._meta_lock = threading.Lock()

    def initialize(self) -> None:
        init_db()
        # Seed local demo academic account securely (hashed password, never plaintext)
        demo_email = "demo@commerceiq.ai"
        if not get_user_by_email(demo_email):
            create_user("Academic Reviewer", demo_email, hash_password("CommerceIQ@2026"), role="admin")

    def get_workspace(self, user_id: int) -> UserWorkspace:
        if user_id in self._workspaces:
            return self._workspaces[user_id]
        with self._meta_lock:
            lock = self._locks.setdefault(user_id, threading.Lock())
        with lock:
            if user_id not in self._workspaces:
                ws = UserWorkspace(user_id)
                user_rec = get_user_by_id(user_id)
                saved_active = user_rec.get("active_dataset_path") if user_rec else ""
                default_candidates = []
                if saved_active and os.path.exists(saved_active):
                    default_candidates.append(saved_active)
                default_candidates.extend([
                    os.path.join(BUNDLED_DIR, "online_retail_II.xlsx"),
                    os.path.join(BUNDLED_DIR, "sample_online_retail.csv"),
                    os.path.join(BUNDLED_DIR, "dataset_1_varied_segments_clean.csv"),
                ])
                for cand in default_candidates:
                    if os.path.exists(cand):
                        ws.load_file_from_path(cand, os.path.basename(cand), horizon_days=90)
                        break
                self._workspaces[user_id] = ws
        return self._workspaces[user_id]

    def list_accessible_datasets(self, user_id: int) -> List[Dict[str, Any]]:
        ws = self.get_workspace(user_id)
        items: List[Dict[str, Any]] = []
        # User's private uploaded datasets (isolated per user)
        for u in list_user_datasets(user_id):
            items.append({
                "filename": u["dataset_name"],
                "source": "uploaded (private)",
                "size_kb": round(u["size_bytes"] / 1024.0, 1),
                "is_active": u["dataset_name"] == ws.dataset_name,
            })
        # Shared read-only bundled benchmark datasets
        if os.path.exists(BUNDLED_DIR):
            for fname in sorted(os.listdir(BUNDLED_DIR)):
                if os.path.splitext(fname.lower())[1] in ALLOWED_EXTENSIONS:
                    fpath = os.path.join(BUNDLED_DIR, fname)
                    items.append({
                        "filename": fname,
                        "source": "bundled",
                        "size_kb": round(os.path.getsize(fpath) / 1024.0, 1),
                        "is_active": fname == ws.dataset_name,
                    })
        return items


workspace_manager = WorkspaceManager()
