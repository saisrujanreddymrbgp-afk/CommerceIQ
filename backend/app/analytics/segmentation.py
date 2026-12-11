"""
CommerceIQ - Intelligent Customer Segmentation
Derives meaningful segments from Predicted CLV, Recency, Frequency, and Monetary value:
Champions, High Value, Loyal Customers, Potential Loyalists, At Risk, Low Value, Inactive.
Only assigns labels supported by the dataset's observed behavioural spread.
"""

from typing import Any, Dict, List

import numpy as np
import pandas as pd


SEGMENT_PALETTE = [
    "Champions",
    "High Value",
    "Loyal Customers",
    "Potential Loyalists",
    "At Risk",
    "Low Value",
    "Inactive",
]


def segment_customers_rfm_clv(customer_df: pd.DataFrame) -> Dict[str, Any]:
    if customer_df.empty:
        return {"segmented_df": customer_df, "summary": [], "scatter": [], "total_customers": 0, "rules_note": ""}

    df = customer_df.copy()
    n = len(df)
    if n < 2:
        df["r_score"] = 3
        df["f_score"] = 3
        df["m_score"] = 3
        df["clv_score"] = 3
        df["rfm_score"] = 9
        df["segment"] = "High Value"
        return {
            "segmented_df": df,
            "summary": [{
                "segment": "High Value",
                "count": int(n),
                "pct_customers": 100.0,
                "revenue_contribution": round(float(df["monetary_total"].sum()), 2),
                "revenue_share_pct": 100.0,
                "avg_clv": round(float(df["predicted_clv"].mean()), 2),
                "avg_monetary": round(float(df["monetary_total"].mean()), 2),
                "avg_frequency": round(float(df["frequency"].mean()), 2),
                "avg_recency_days": round(float(df["recency_days"].mean()), 1),
            }],
            "scatter": [],
            "total_customers": int(n),
            "rules_note": "Single-customer dataset; assigned default segment without multi-tier ranking.",
        }

    # Quantile ranks 1..5 (higher = better)
    r_q = pd.qcut(df["recency_days"].rank(method="first", ascending=False), q=min(5, n), labels=False, duplicates="drop") + 1
    f_q = pd.qcut(df["frequency"].rank(method="first", ascending=True), q=min(5, n), labels=False, duplicates="drop") + 1
    m_q = pd.qcut(df["monetary_total"].rank(method="first", ascending=True), q=min(5, n), labels=False, duplicates="drop") + 1
    clv_q = pd.qcut(df["predicted_clv"].rank(method="first", ascending=True), q=min(5, n), labels=False, duplicates="drop") + 1

    df["r_score"] = r_q
    df["f_score"] = f_q
    df["m_score"] = m_q
    df["clv_score"] = clv_q
    df["rfm_score"] = r_q + f_q + m_q

    med_recency = float(df["recency_days"].median())
    p75_recency = float(df["recency_days"].quantile(0.75))

    def _assign_label(row: pd.Series) -> str:
        r = int(row["r_score"])
        f = int(row["f_score"])
        m = int(row["m_score"])
        c = int(row["clv_score"])
        rec_d = float(row["recency_days"])

        if r >= 4 and f >= 4 and (m >= 4 or c >= 4):
            return "Champions"
        if c >= 4 and m >= 4:
            return "High Value"
        if f >= 3 and r >= 3:
            return "Loyal Customers"
        if r >= 4 and f <= 2:
            return "Potential Loyalists"
        if r == 1 and rec_d >= max(p75_recency, 90.0) and f <= 2:
            return "Inactive"
        if r <= 2 and (f >= 2 or m >= 3 or rec_d > med_recency):
            return "At Risk"
        return "Low Value"

    if n >= 12:
        df["segment"] = df.apply(_assign_label, axis=1)
        rules_note = (
            "Segments are assigned using empirical RFM + Predicted CLV quintiles. "
            "Inactive is only assigned to the lowest-recency dormant tail; Champions require top-quintile recency, frequency, and value."
        )
    else:
        # Small-dataset safe rule: avoid inventing unsupported fine-grained labels
        med_val = float(df["predicted_clv"].median())
        df["segment"] = np.where(df["predicted_clv"] >= med_val, "High Value", "Low Value")
        rules_note = (
            f"Dataset contains only {n} customers; restricted segmentation to 'High Value' and 'Low Value' "
            "to avoid assigning unsupported 7-tier labels."
        )

    total_rev = float(df["monetary_total"].sum()) or 1.0
    summary: List[Dict[str, Any]] = []
    for seg in SEGMENT_PALETTE:
        sub = df[df["segment"] == seg]
        if sub.empty:
            continue
        seg_rev = float(sub["monetary_total"].sum())
        summary.append({
            "segment": seg,
            "count": int(len(sub)),
            "pct_customers": round(float(len(sub) / n * 100), 2),
            "revenue_contribution": round(seg_rev, 2),
            "revenue_share_pct": round(float(seg_rev / total_rev * 100), 2),
            "avg_clv": round(float(sub["predicted_clv"].mean()), 2),
            "avg_monetary": round(float(sub["monetary_total"].mean()), 2),
            "avg_frequency": round(float(sub["frequency"].mean()), 2),
            "avg_recency_days": round(float(sub["recency_days"].mean()), 1),
        })

    scatter_df = df.sample(n=min(500, len(df)), random_state=42) if len(df) > 500 else df
    scatter = [
        {
            "customer_id": str(r["Customer ID"]),
            "recency_days": round(float(r["recency_days"]), 1),
            "frequency": int(r["frequency"]),
            "monetary_total": round(float(r["monetary_total"]), 2),
            "predicted_clv": round(float(r["predicted_clv"]), 2),
            "segment": str(r["segment"]),
            "rfm_score": int(r["rfm_score"]),
        }
        for _, r in scatter_df.iterrows()
    ]

    return {
        "segmented_df": df,
        "summary": summary,
        "scatter": scatter,
        "total_customers": int(n),
        "rules_note": rules_note,
    }
