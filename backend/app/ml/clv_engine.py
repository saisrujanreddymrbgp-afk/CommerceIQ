"""
CommerceIQ - Supervised CLV Prediction Engine
Supports 90-day, 180-day, and 270-day future-window CLV proxy horizons.
Features strictly leak-free historical engineering, rolling multi-cutoff temporal
validation, target-transform comparison (Original vs Log1p), and benchmarking across:
  - Median Baseline & Mean Baseline
  - Ridge Regression (RobustScaler)
  - Random Forest Regressor
  - HistGradientBoosting Regressor
  - Gradient Boosting Regressor
"""

import os
from typing import Any, Dict, List, Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import TransformedTargetRegressor
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import GradientBoostingRegressor, HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import RobustScaler

from app.core.config import MODELS_DIR


FEATURE_COLS: List[str] = [
    "recency_days",
    "frequency",
    "monetary_total",
    "avg_order_value",
    "order_value_std",
    "avg_purchase_quantity",
    "purchase_interval_days",
    "total_quantity",
    "unique_products",
    "tenure_days",
    "historical_returns_ratio",
    "purchase_trend",
    "active_months",
    "monthly_spend_mean",
    "monthly_spend_std",
    "spend_velocity_30d",
    "recent_30d_spend",
    "recent_60d_spend",
]

BASELINE_NO_LEAK_COLS: List[str] = [
    "recency_days",
    "frequency",
    "avg_order_value",
    "order_value_std",
    "avg_purchase_quantity",
    "purchase_interval_days",
    "total_quantity",
    "unique_products",
    "tenure_days",
    "historical_returns_ratio",
    "active_months",
]


def compute_customer_features(
    df_window: pd.DataFrame,
    ref_date: pd.Timestamp,
    cancel_counts: Optional[Dict[str, int]] = None,
) -> pd.DataFrame:
    if df_window.empty:
        return pd.DataFrame(columns=["Customer ID"] + FEATURE_COLS + ["country", "first_purchase", "last_purchase"])

    c_map = cancel_counts or {}
    inv_agg = (
        df_window.groupby(["Customer ID", "Invoice"], as_index=False)
        .agg(
            order_date=("InvoiceDate", "max"),
            order_rev=("OrderAmount", "sum"),
            order_qty=("Quantity", "sum"),
        )
    )

    cust = (
        inv_agg.groupby("Customer ID")
        .agg(
            last_purchase=("order_date", "max"),
            first_purchase=("order_date", "min"),
            frequency=("Invoice", "nunique"),
            monetary_total=("order_rev", "sum"),
            avg_order_value=("order_rev", "mean"),
            order_value_std=("order_rev", "std"),
            avg_purchase_quantity=("order_qty", "mean"),
            total_quantity=("order_qty", "sum"),
        )
        .reset_index()
    )

    prod_div = df_window.groupby("Customer ID")["StockCode"].nunique().rename("unique_products").reset_index()
    country_mode = (
        df_window.groupby("Customer ID")["Country"]
        .agg(lambda s: s.mode().iloc[0] if not s.mode().empty else "Unknown")
        .rename("country")
        .reset_index()
    )

    # Monthly spending patterns strictly within df_window
    tmp_m = df_window[["Customer ID", "InvoiceDate", "OrderAmount"]].copy()
    tmp_m["ym"] = pd.to_datetime(tmp_m["InvoiceDate"]).dt.to_period("M")
    monthly_cust = tmp_m.groupby(["Customer ID", "ym"], as_index=False)["OrderAmount"].sum()
    monthly_stats = (
        monthly_cust.groupby("Customer ID")
        .agg(
            active_months=("ym", "nunique"),
            monthly_spend_mean=("OrderAmount", "mean"),
            monthly_spend_std=("OrderAmount", "std"),
        )
        .reset_index()
    )

    cut_30 = ref_date - pd.Timedelta(days=30)
    cut_60 = ref_date - pd.Timedelta(days=60)
    rec30 = (
        df_window[df_window["InvoiceDate"] >= cut_30]
        .groupby("Customer ID")["OrderAmount"]
        .sum()
        .rename("recent_30d_spend")
        .reset_index()
    )
    rec60 = (
        df_window[df_window["InvoiceDate"] >= cut_60]
        .groupby("Customer ID")["OrderAmount"]
        .sum()
        .rename("recent_60d_spend")
        .reset_index()
    )

    feat = cust.merge(prod_div, on="Customer ID", how="left")
    feat = feat.merge(country_mode, on="Customer ID", how="left")
    feat = feat.merge(monthly_stats, on="Customer ID", how="left")
    feat = feat.merge(rec30, on="Customer ID", how="left")
    feat = feat.merge(rec60, on="Customer ID", how="left")

    feat["order_value_std"] = feat["order_value_std"].fillna(0.0)
    feat["monthly_spend_std"] = feat["monthly_spend_std"].fillna(0.0)
    feat["monthly_spend_mean"] = feat["monthly_spend_mean"].fillna(feat["monetary_total"])
    feat["active_months"] = feat["active_months"].fillna(1.0)
    feat["recent_30d_spend"] = feat["recent_30d_spend"].fillna(0.0)
    feat["recent_60d_spend"] = feat["recent_60d_spend"].fillna(0.0)

    feat["recency_days"] = (ref_date - feat["last_purchase"]).dt.total_seconds().div(86400.0).clip(lower=0.0)
    feat["tenure_days"] = (ref_date - feat["first_purchase"]).dt.total_seconds().div(86400.0).clip(lower=1.0)
    span_orders = (feat["last_purchase"] - feat["first_purchase"]).dt.total_seconds().div(86400.0).clip(lower=0.0)
    feat["purchase_interval_days"] = np.where(
        feat["frequency"] > 1,
        span_orders / np.maximum(feat["frequency"] - 1, 1),
        feat["tenure_days"],
    )
    feat["spend_velocity_30d"] = (feat["monetary_total"] / np.maximum(feat["tenure_days"], 1.0)) * 30.0

    # Historical returns ratio & purchase trend (recent 30d vs earlier 30d run-rate)
    cancels = feat["Customer ID"].map(lambda c: float(c_map.get(str(c), 0)))
    feat["historical_returns_ratio"] = cancels / np.maximum(feat["frequency"] + cancels, 1.0)
    earlier_spend = (feat["monetary_total"] - feat["recent_30d_spend"]).clip(lower=0.0)
    earlier_months = np.maximum((feat["tenure_days"] - 30.0) / 30.0, 1.0)
    earlier_rate = earlier_spend / earlier_months
    feat["purchase_trend"] = np.clip(
        np.where(
            earlier_rate > 0,
            feat["recent_30d_spend"] / earlier_rate,
            np.where(feat["recent_30d_spend"] > 0, 1.0, 0.0),
        ),
        0.0,
        10.0,
    )

    for col in FEATURE_COLS:
        feat[col] = pd.to_numeric(feat[col], errors="coerce").fillna(0.0).round(4)

    return feat


def _build_window_pair(
    df_clean: pd.DataFrame,
    df_returns: pd.DataFrame,
    cutoff_dt: pd.Timestamp,
    horizon_end_dt: pd.Timestamp,
) -> pd.DataFrame:
    obs_df = df_clean[df_clean["InvoiceDate"] <= cutoff_dt]
    fut_df = df_clean[(df_clean["InvoiceDate"] > cutoff_dt) & (df_clean["InvoiceDate"] <= horizon_end_dt)]
    if obs_df.empty or fut_df.empty:
        return pd.DataFrame()

    obs_cancel_counts = (
        df_returns[df_returns["InvoiceDate"] <= cutoff_dt]
        .groupby("Customer ID")["Invoice"]
        .nunique()
        .to_dict()
        if df_returns is not None
        and not df_returns.empty
        and "Customer ID" in df_returns.columns
        and "InvoiceDate" in df_returns.columns
        else {}
    )
    obs_feats = compute_customer_features(obs_df, cutoff_dt, obs_cancel_counts)
    fut_target = fut_df.groupby("Customer ID")["OrderAmount"].sum().rename("future_clv").reset_index()
    mod_df = obs_feats.merge(fut_target, on="Customer ID", how="left")
    mod_df["future_clv"] = mod_df["future_clv"].fillna(0.0).clip(lower=0.0)
    return mod_df


def prepare_clv_modeling_data(
    df_clean: pd.DataFrame,
    df_returns: pd.DataFrame,
    horizon_days: int = 90,
) -> Dict[str, Any]:
    if df_clean.empty:
        raise ValueError("Cleaned dataset is empty; cannot compute CLV features.")

    full_cancel_counts = (
        df_returns.groupby("Customer ID")["Invoice"].nunique().to_dict()
        if df_returns is not None and not df_returns.empty and "Customer ID" in df_returns.columns
        else {}
    )

    min_dt = pd.to_datetime(df_clean["InvoiceDate"].min())
    max_dt = pd.to_datetime(df_clean["InvoiceDate"].max())
    span_days = max(0, int((max_dt - min_dt).total_seconds() // 86400))

    full_features = compute_customer_features(df_clean, max_dt, full_cancel_counts)

    effective_horizon = int(horizon_days)
    horizon_adjusted_note = None
    if span_days >= 30 and span_days < horizon_days + 45:
        effective_horizon = max(14, int(round(span_days * 0.30)))
        horizon_adjusted_note = (
            f"Requested {horizon_days}-day horizon exceeds available dataset span ({span_days} days); "
            f"evaluated using an adapted {effective_horizon}-day future window."
        )

    cutoff_dt = max_dt - pd.Timedelta(days=effective_horizon)
    use_temporal = False
    limitation_notice = None
    rolling_datasets: List[Dict[str, Any]] = []

    if span_days >= 30:
        mod_df = _build_window_pair(df_clean, df_returns, cutoff_dt, max_dt)
        pos_buyers = int((mod_df["future_clv"] > 0).sum()) if not mod_df.empty else 0

        if len(mod_df) >= 20 and pos_buyers >= 5:
            use_temporal = True
            active_cols = FEATURE_COLS
            target_desc = f"Future-window net revenue proxy in ({cutoff_dt.strftime('%Y-%m-%d')}, {max_dt.strftime('%Y-%m-%d')}] ({effective_horizon} days)"
            obs_desc = f"{min_dt.strftime('%Y-%m-%d')} to {cutoff_dt.strftime('%Y-%m-%d')}"

            # Secondary earlier rolling cutoff when history >= 2 * horizon + 45 days
            if span_days >= (2 * effective_horizon + 45):
                cutoff_2 = max_dt - pd.Timedelta(days=2 * effective_horizon)
                roll_df = _build_window_pair(df_clean, df_returns, cutoff_2, cutoff_dt)
                if len(roll_df) >= 20 and int((roll_df["future_clv"] > 0).sum()) >= 5:
                    rolling_datasets.append({
                        "cutoff_date": cutoff_2.strftime("%Y-%m-%d"),
                        "horizon_end": cutoff_dt.strftime("%Y-%m-%d"),
                        "df": roll_df,
                    })
        else:
            limitation_notice = (
                f"Only {pos_buyers} repeat buyers appeared in the future window. Switched to a clearly labelled "
                f"Historical-Value Estimation Baseline (excluding total spend from predictors to avoid leakage)."
            )
    else:
        limitation_notice = (
            f"Dataset spans only {span_days} days, insufficient for a future-horizon split. "
            f"Switched to a clearly labelled Historical-Value Estimation Baseline."
        )

    if not use_temporal:
        mod_df = full_features.copy()
        factor = np.maximum(mod_df["tenure_days"] / max(float(horizon_days), 30.0), 1.0)
        mod_df["future_clv"] = (mod_df["monetary_total"] / factor).round(4)
        active_cols = BASELINE_NO_LEAK_COLS
        obs_desc = f"{min_dt.strftime('%Y-%m-%d')} to {max_dt.strftime('%Y-%m-%d')} ({span_days} days)"
        target_desc = f"Estimated {horizon_days}-day spend run-rate baseline (not future-validated)"

    if len(mod_df) < 100 and not limitation_notice:
        limitation_notice = f"Small sample size ({len(mod_df)} observation customers): out-of-sample variance may be elevated."

    return {
        "validation_mode": "temporal_future_window" if use_temporal else "historical_baseline",
        "limitation_notice": limitation_notice or horizon_adjusted_note,
        "requested_horizon_days": int(horizon_days),
        "effective_horizon_days": int(effective_horizon),
        "observation_window": obs_desc,
        "target_definition": target_desc,
        "cutoff_date": cutoff_dt.strftime("%Y-%m-%d"),
        "feature_cols": active_cols,
        "modeling_df": mod_df,
        "rolling_datasets": rolling_datasets,
        "full_features": full_features,
        "disclaimer": (
            "CLV is modeled as estimated future-window customer revenue over the selected horizon "
            "using historical transaction patterns—not guaranteed lifetime revenue."
        ),
    }


def train_clv_models(
    clv_data: Dict[str, Any],
    model_filename: str,
) -> Dict[str, Any]:
    mod_df: pd.DataFrame = clv_data["modeling_df"]
    feature_cols: List[str] = clv_data["feature_cols"]

    if len(mod_df) < 10:
        raise ValueError(f"At least 10 unique customers are required to train CLV models (found {len(mod_df)}).")

    X = mod_df[feature_cols].fillna(0.0).values
    y = mod_df["future_clv"].astype(float).clip(lower=0.0).values

    test_size = 0.2 if len(mod_df) >= 25 else 0.25
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=test_size, random_state=42)

    candidates = {
        "Median Baseline": DummyRegressor(strategy="median"),
        "Mean Baseline": DummyRegressor(strategy="mean"),
        "Linear Regression": Pipeline([
            ("scaler", RobustScaler()),
            ("reg", LinearRegression()),
        ]),
        "Ridge Regression": Pipeline([
            ("scaler", RobustScaler()),
            ("reg", Ridge(alpha=50.0)),
        ]),
        "Random Forest Regressor": RandomForestRegressor(
            n_estimators=200,
            max_depth=6,
            min_samples_leaf=8,
            random_state=42,
            n_jobs=-1,
        ),
        "HistGradientBoosting Regressor": HistGradientBoostingRegressor(
            max_iter=120,
            learning_rate=0.04,
            max_depth=3,
            min_samples_leaf=15,
            l2_regularization=5.0,
            random_state=42,
        ),
        "Gradient Boosting Regressor": GradientBoostingRegressor(
            n_estimators=120,
            learning_rate=0.04,
            max_depth=3,
            min_samples_leaf=10,
            subsample=0.8,
            random_state=42,
        ),
    }

    trained: Dict[str, Any] = {}
    metrics: List[Dict[str, Any]] = []
    preds_map: Dict[str, np.ndarray] = {}

    for name, model in candidates.items():
        model.fit(X_train, y_train)
        preds = np.clip(model.predict(X_test), 0.0, None)
        mae = float(mean_absolute_error(y_test, preds))
        rmse = float(root_mean_squared_error(y_test, preds))
        r2 = float(r2_score(y_test, preds)) if len(np.unique(y_test)) > 1 else 0.0

        trained[name] = model
        preds_map[name] = preds
        metrics.append({
            "model_name": name,
            "mae": round(mae, 2),
            "rmse": round(rmse, 2),
            "r2": round(r2, 4),
            "is_baseline": "Baseline" in name,
        })

    median_row = next(m for m in metrics if m["model_name"] == "Median Baseline")
    mean_row = next(m for m in metrics if m["model_name"] == "Mean Baseline")
    median_mae, median_rmse = median_row["mae"], median_row["rmse"]
    best_baseline_rmse = min(median_rmse, mean_row["rmse"])

    for m in metrics:
        m["mae_improvement_pct"] = round(float((median_mae - m["mae"]) / max(median_mae, 1e-6) * 100), 2)
        m["rmse_improvement_pct"] = round(float((median_rmse - m["rmse"]) / max(median_rmse, 1e-6) * 100), 2)
        m["beats_median_baseline"] = bool(m["rmse"] < median_rmse)
        m["beats_all_baselines"] = bool(m["rmse"] < best_baseline_rmse)

    # Select best model by combined RMSE + MAE rank (avoiding blind R²-only selection)
    ml_only = [m for m in metrics if not m["is_baseline"]]
    ml_only.sort(key=lambda m: (m["rmse"] + 0.5 * m["mae"], -m["r2"]))
    best_ml = ml_only[0]
    best_name = best_ml["model_name"]
    for m in metrics:
        m["is_best"] = m["model_name"] == best_name

    # Task 5: Compare Original vs Log1p target transformation transparently on Random Forest
    rf_log = TransformedTargetRegressor(
        regressor=RandomForestRegressor(n_estimators=200, max_depth=6, min_samples_leaf=8, random_state=42, n_jobs=-1),
        func=np.log1p,
        inverse_func=np.expm1,
    )
    rf_log.fit(X_train, y_train)
    p_log = np.clip(rf_log.predict(X_test), 0.0, None)
    rf_orig_row = next(m for m in metrics if m["model_name"] == "Random Forest Regressor")
    target_transform_comparison = [
        {"target_mode": "Original Target (y)", "model": "Random Forest", "mae": rf_orig_row["mae"], "rmse": rf_orig_row["rmse"], "r2": rf_orig_row["r2"]},
        {
            "target_mode": "Log1p Target (expm1 inverse)",
            "model": "Random Forest (Log1p)",
            "mae": round(float(mean_absolute_error(y_test, p_log)), 2),
            "rmse": round(float(root_mean_squared_error(y_test, p_log)), 2),
            "r2": round(float(r2_score(y_test, p_log)) if len(np.unique(y_test)) > 1 else 0.0, 4),
        },
    ]

    # Task 3: Evaluate champion model on earlier rolling cutoff(s) if available
    rolling_validation: List[Dict[str, Any]] = [
        {
            "cutoff_date": clv_data["cutoff_date"],
            "customers": int(len(y_test)),
            "mae": best_ml["mae"],
            "rmse": best_ml["rmse"],
            "r2": best_ml["r2"],
            "split": "Primary Test Cutoff",
        }
    ]
    best_model = trained[best_name]
    for r_item in clv_data.get("rolling_datasets", []):
        rdf = r_item["df"]
        Xr = rdf[feature_cols].fillna(0.0).values
        yr = rdf["future_clv"].astype(float).clip(lower=0.0).values
        pr = np.clip(best_model.predict(Xr), 0.0, None)
        rolling_validation.append({
            "cutoff_date": r_item["cutoff_date"],
            "customers": int(len(yr)),
            "mae": round(float(mean_absolute_error(yr, pr)), 2),
            "rmse": round(float(root_mean_squared_error(yr, pr)), 2),
            "r2": round(float(r2_score(yr, pr)) if len(np.unique(yr)) > 1 else 0.0, 4),
            "split": "Earlier Rolling Cutoff",
        })

    # Outliers & zero-inflation diagnostics
    q1_y, q3_y = np.percentile(y, [25, 75])
    iqr_y = q3_y - q1_y
    outlier_count = int((y > (q3_y + 3.0 * iqr_y)).sum()) if iqr_y > 0 else 0
    zero_future_pct = round(float((y == 0).mean() * 100), 1)

    if hasattr(best_model, "feature_importances_"):
        raw_imp = np.asarray(best_model.feature_importances_, dtype=float)
    elif hasattr(best_model, "named_steps") and hasattr(best_model.named_steps.get("reg"), "coef_"):
        raw_imp = np.abs(np.asarray(best_model.named_steps["reg"].coef_, dtype=float))
    else:
        raw_imp = np.asarray(trained["Random Forest Regressor"].feature_importances_, dtype=float)

    total_imp = float(raw_imp.sum()) or 1.0
    feat_imp = [
        {"feature": col, "importance_pct": round(float(val / total_imp * 100), 2)}
        for col, val in zip(feature_cols, raw_imp)
    ]
    feat_imp.sort(key=lambda x: x["importance_pct"], reverse=True)

    best_preds = preds_map[best_name]
    step = max(1, len(y_test) // 250)
    actual_vs_predicted = [
        {"actual": round(float(a), 2), "predicted": round(float(p), 2)}
        for a, p in list(zip(y_test, best_preds))[::step]
    ]

    poor_performance_warning = None
    if not best_ml["beats_all_baselines"] or best_ml["r2"] <= 0.0:
        poor_performance_warning = (
            f"Honest Diagnostic: '{best_name}' achieved R² = {best_ml['r2']} "
            f"(RMSE = {best_ml['rmse']} vs Best Baseline RMSE = {best_baseline_rmse}). "
            f"With {zero_future_pct}% zero-spend targets and {outlier_count} extreme spenders, "
            f"historical features in this dataset have limited predictive signal over simple baselines."
        )

    bundle = {
        "best_model_name": best_name,
        "models": trained,
        "feature_cols": feature_cols,
        "metrics": metrics,
        "target_transform_comparison": target_transform_comparison,
        "rolling_validation": rolling_validation,
        "feature_importance": feat_imp,
        "actual_vs_predicted": actual_vs_predicted,
        "meta": {
            "validation_mode": clv_data["validation_mode"],
            "limitation_notice": clv_data["limitation_notice"],
            "poor_performance_warning": poor_performance_warning,
            "requested_horizon_days": clv_data["requested_horizon_days"],
            "effective_horizon_days": clv_data["effective_horizon_days"],
            "observation_window": clv_data["observation_window"],
            "target_definition": clv_data["target_definition"],
            "disclaimer": clv_data["disclaimer"],
            "train_customers": int(len(X_train)),
            "test_customers": int(len(X_test)),
            "total_customers_modeled": int(len(mod_df)),
            "zero_future_pct": zero_future_pct,
            "target_outliers_3iqr": outlier_count,
            "best_beats_baseline": best_ml["beats_all_baselines"],
        },
    }

    os.makedirs(MODELS_DIR, exist_ok=True)
    joblib.dump(bundle, os.path.join(MODELS_DIR, model_filename))
    return bundle


def score_customers(bundle: Dict[str, Any], full_features: pd.DataFrame, model_name: Optional[str] = None) -> pd.DataFrame:
    chosen = model_name if model_name and model_name in bundle["models"] else bundle["best_model_name"]
    model = bundle["models"][chosen]
    X = full_features[bundle["feature_cols"]].fillna(0.0).values
    preds = np.clip(model.predict(X), 0.0, None)

    out = full_features.copy()
    out["predicted_clv"] = np.round(preds, 2)
    out["model_used"] = chosen
    return out
