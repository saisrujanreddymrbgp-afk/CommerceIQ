"""
CommerceIQ - Objective: TF-IDF + MiniBatchKMeans Product Grouping & PCA Purchase Pattern Analysis
"""

import re
from typing import Any, Dict, List

import numpy as np
import pandas as pd
from sklearn.cluster import MiniBatchKMeans
from sklearn.decomposition import PCA
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import StandardScaler


def _clean_text(text: Any) -> str:
    s = str(text).lower()
    s = re.sub(r"[^a-z\s]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def build_product_groups_tfidf(df_clean: pd.DataFrame) -> Dict[str, Any]:
    """
    Uses explicit ProductCategory if available (>= 2 distinct categories);
    otherwise cleans Description text, applies TF-IDF, and clusters items
    with MiniBatchKMeans into interpretable product groups.
    """
    df = df_clean.copy()
    has_explicit_cat = (
        "ProductCategory" in df.columns
        and df["ProductCategory"].dropna().nunique() >= 2
        and not (df["ProductCategory"].astype(str).str.lower() == "general retail").all()
    )

    if has_explicit_cat:
        df["ProductGroup"] = df["ProductCategory"].fillna("General").astype(str).str.strip()
        method_explanation = (
            "Used the explicit product category column present in the uploaded dataset."
        )
        return {"df": df, "method": "explicit_category", "explanation": method_explanation}

    # Text cleaning + TF-IDF + MiniBatchKMeans
    unique_descs = df["Description"].fillna("general item").astype(str).unique()
    cleaned_descs = [_clean_text(d) or "general item" for d in unique_descs]

    n_groups = min(8, max(2, len(unique_descs) // 8))
    if len(unique_descs) < 4:
        df["ProductGroup"] = df["Description"].astype(str).str[:25]
        return {
            "df": df,
            "method": "description_direct",
            "explanation": "Too few unique product descriptions for TF-IDF clustering; grouped directly by item name.",
        }

    try:
        vec = TfidfVectorizer(max_features=350, stop_words="english", ngram_range=(1, 2))
        tfidf_matrix = vec.fit_transform(cleaned_descs)
    except ValueError:
        try:
            vec = TfidfVectorizer(max_features=350, token_pattern=r"(?u)\b\w+\b")
            tfidf_matrix = vec.fit_transform(cleaned_descs)
        except ValueError:
            df["ProductGroup"] = "General Catalog"
            return {
                "df": df,
                "method": "fallback_general",
                "explanation": "Product descriptions contained no indexable tokens; assigned to General Catalog.",
            }
    n_clusters = min(n_groups, tfidf_matrix.shape[0])

    km = MiniBatchKMeans(n_clusters=n_clusters, random_state=42, batch_size=256, n_init=5)
    labels = km.fit_predict(tfidf_matrix)

    terms = np.array(vec.get_feature_names_out())
    cluster_names: Dict[int, str] = {}
    for cid in range(n_clusters):
        center = km.cluster_centers_[cid]
        top_idx = center.argsort()[::-1][:2]
        kws = [terms[i].title() for i in top_idx if i < len(terms) and center[i] > 0]
        cluster_names[cid] = " / ".join(kws) if kws else f"Group {cid + 1}"

    # Ensure unique labels
    seen_names: Dict[str, int] = {}
    for cid, cname in list(cluster_names.items()):
        if cname in seen_names:
            seen_names[cname] += 1
            cluster_names[cid] = f"{cname} ({seen_names[cname]})"
        else:
            seen_names[cname] = 1

    desc_to_group = {raw_d: cluster_names[int(lbl)] for raw_d, lbl in zip(unique_descs, labels)}
    df["ProductGroup"] = df["Description"].fillna("general item").astype(str).map(desc_to_group)

    method_explanation = (
        f"No product category column was provided. Cleaned {len(unique_descs)} unique product descriptions, "
        f"vectorized with TF-IDF ({tfidf_matrix.shape[1]} features), and clustered into {n_clusters} semantic "
        f"product groups using MiniBatchKMeans."
    )
    return {"df": df, "method": "tfidf_minibatch_kmeans", "explanation": method_explanation}


def run_pca_purchase_analysis(
    df_clean: pd.DataFrame,
    customer_df: pd.DataFrame,
) -> Dict[str, Any]:
    if df_clean.empty:
        return {}

    grp_res = build_product_groups_tfidf(df_clean)
    df = grp_res["df"]

    # Product-group summary
    pg_agg = (
        df.groupby("ProductGroup", as_index=False)
        .agg(
            revenue=("OrderAmount", "sum"),
            quantity=("Quantity", "sum"),
            orders=("Invoice", "nunique"),
            customers=("Customer ID", "nunique"),
        )
        .sort_values("revenue", ascending=False)
    )
    total_rev = float(pg_agg["revenue"].sum()) or 1.0
    product_groups = [
        {
            "group": str(r["ProductGroup"]),
            "revenue": round(float(r["revenue"]), 2),
            "revenue_share_pct": round(float(r["revenue"] / total_rev * 100), 2),
            "quantity": int(r["quantity"]),
            "orders": int(r["orders"]),
            "customers": int(r["customers"]),
        }
        for _, r in pg_agg.iterrows()
    ]

    # Customer x ProductGroup Spend Matrix
    pivot = df.pivot_table(
        index="Customer ID",
        columns="ProductGroup",
        values="OrderAmount",
        aggfunc="sum",
        fill_value=0.0,
    )

    explained_variance: List[Dict[str, Any]] = []
    pca_points: List[Dict[str, Any]] = []
    loadings: List[Dict[str, Any]] = []
    cluster_summary: List[Dict[str, Any]] = []

    seg_lookup = customer_df.set_index("Customer ID")["segment"].to_dict() if "segment" in customer_df.columns else {}
    clv_lookup = customer_df.set_index("Customer ID")["predicted_clv"].to_dict() if "predicted_clv" in customer_df.columns else {}

    if pivot.shape[0] >= 3 and pivot.shape[1] >= 2:
        mat = StandardScaler().fit_transform(np.log1p(pivot.clip(lower=0.0).values))
        n_comp = min(6, pivot.shape[0], pivot.shape[1])
        pca = PCA(n_components=n_comp, random_state=42)
        coords = pca.fit_transform(mat)

        # MiniBatchKMeans purchasing clusters in PCA space
        n_pclust = min(4, pivot.shape[0])
        p_labels = MiniBatchKMeans(n_clusters=n_pclust, random_state=42, n_init=5).fit_predict(coords[:, :min(3, coords.shape[1])])

        cum = 0.0
        for idx, ratio in enumerate(pca.explained_variance_ratio_):
            pct = float(ratio * 100)
            cum += pct
            explained_variance.append({
                "component": f"PC{idx + 1}",
                "variance_pct": round(pct, 2),
                "cumulative_pct": round(min(100.0, cum), 2),
            })

        group_cols = [str(c) for c in pivot.columns]
        for j, gname in enumerate(group_cols):
            loadings.append({
                "group": gname,
                "pc1_loading": round(float(pca.components_[0, j]), 4),
                "pc2_loading": round(float(pca.components_[1, j]), 4) if pca.components_.shape[0] > 1 else 0.0,
            })

        # Top product affinity per customer
        top_group_series = pivot.idxmax(axis=1).to_dict()
        total_spend_series = pivot.sum(axis=1).to_dict()

        # Build full customer list (sampled if > 600 for scatter, keep searchable lookup)
        all_points: List[Dict[str, Any]] = []
        for i, cid in enumerate(pivot.index):
            cid_s = str(cid)
            all_points.append({
                "customer_id": cid_s,
                "pc1": round(float(coords[i, 0]), 3),
                "pc2": round(float(coords[i, 1]), 3) if coords.shape[1] > 1 else 0.0,
                "purchase_cluster": f"Pattern Cluster {int(p_labels[i]) + 1}",
                "segment": str(seg_lookup.get(cid_s, "Unknown")),
                "predicted_clv": round(float(clv_lookup.get(cid_s, 0.0)), 2),
                "total_spend": round(float(total_spend_series.get(cid, 0.0)), 2),
                "top_group": str(top_group_series.get(cid, "General")),
            })

        # Cluster summary
        pts_df = pd.DataFrame(all_points)
        for cname, grp in pts_df.groupby("purchase_cluster"):
            dom_group = grp["top_group"].mode().iloc[0] if not grp["top_group"].mode().empty else "Mixed"
            cluster_summary.append({
                "cluster": cname,
                "customers": int(len(grp)),
                "avg_spend": round(float(grp["total_spend"].mean()), 2),
                "avg_clv": round(float(grp["predicted_clv"].mean()), 2),
                "dominant_product_group": str(dom_group),
            })

        step = max(1, len(all_points) // 500)
        pca_points = all_points[::step]
    else:
        explained_variance = [{"component": "PC1", "variance_pct": 100.0, "cumulative_pct": 100.0}]

    # Monthly trends & Top Products
    df["YearMonth"] = pd.to_datetime(df["InvoiceDate"]).dt.to_period("M").astype(str)
    monthly = (
        df.groupby("YearMonth", as_index=False)
        .agg(revenue=("OrderAmount", "sum"), orders=("Invoice", "nunique"), customers=("Customer ID", "nunique"))
        .sort_values("YearMonth")
    )
    monthly_trends = [
        {
            "month": str(r["YearMonth"]),
            "revenue": round(float(r["revenue"]), 2),
            "orders": int(r["orders"]),
            "customers": int(r["customers"]),
        }
        for _, r in monthly.iterrows()
    ]

    top_prods_df = (
        df.groupby(["StockCode", "Description", "ProductGroup"], as_index=False)
        .agg(revenue=("OrderAmount", "sum"), quantity=("Quantity", "sum"), orders=("Invoice", "nunique"))
        .sort_values("revenue", ascending=False)
        .head(15)
    )
    top_products = [
        {
            "stock_code": str(r["StockCode"]),
            "description": str(r["Description"])[:48],
            "product_group": str(r["ProductGroup"]),
            "revenue": round(float(r["revenue"]), 2),
            "quantity": int(r["quantity"]),
            "orders": int(r["orders"]),
        }
        for _, r in top_prods_df.iterrows()
    ]

    return {
        "grouping_method": grp_res["method"],
        "grouping_explanation": grp_res["explanation"],
        "pca_explanation": (
            "Principal Component Analysis (PCA) projects each customer's multi-category spending profile onto orthogonal "
            "axes (PC1, PC2, ...) that capture maximum variance in purchasing preferences, revealing distinct buyer archetypes."
        ),
        "matrix_shape": {"customers": int(pivot.shape[0]), "product_groups": int(pivot.shape[1])},
        "explained_variance": explained_variance,
        "pca_scatter": pca_points,
        "loadings": loadings,
        "cluster_summary": cluster_summary,
        "product_groups": product_groups,
        "monthly_trends": monthly_trends,
        "top_products": top_products,
    }
