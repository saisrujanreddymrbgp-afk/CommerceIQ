"""
CommerceIQ - Statistical & Log-Normal Distribution Analysis
Computes Mean, Median, Mode, Std Dev, Variance, Min, Max, Quartiles,
Percentiles, Skewness, Kurtosis, and rigorous Log-Normality hypothesis testing on CLV.
"""

from typing import Any, Dict, List

import numpy as np
import pandas as pd
from scipy import stats


def _describe_series(series: pd.Series, name: str) -> Dict[str, Any]:
    s = pd.to_numeric(series, errors="coerce").dropna()
    if s.empty:
        return {"metric": name, "count": 0}

    arr = s.values.astype(float)
    mode_res = stats.mode(np.round(arr, 2), keepdims=True)
    mode_val = float(mode_res.mode[0]) if len(mode_res.mode) > 0 else float(np.median(arr))

    q1, q2, q3 = np.percentile(arr, [25, 50, 75])
    percentiles = {
        f"p{p}": round(float(np.percentile(arr, p)), 2)
        for p in (5, 10, 25, 50, 75, 90, 95, 99)
    }

    return {
        "metric": name,
        "count": int(len(arr)),
        "mean": round(float(np.mean(arr)), 2),
        "median": round(float(q2), 2),
        "mode": round(mode_val, 2),
        "std_dev": round(float(np.std(arr, ddof=1)) if len(arr) > 1 else 0.0, 2),
        "variance": round(float(np.var(arr, ddof=1)) if len(arr) > 1 else 0.0, 2),
        "min": round(float(np.min(arr)), 2),
        "max": round(float(np.max(arr)), 2),
        "q1": round(float(q1), 2),
        "q2": round(float(q2), 2),
        "q3": round(float(q3), 2),
        "iqr": round(float(q3 - q1), 2),
        "skewness": round(float(stats.skew(arr)) if len(arr) > 2 and np.std(arr) > 0 else 0.0, 3),
        "kurtosis": round(float(stats.kurtosis(arr)) if len(arr) > 3 and np.std(arr) > 0 else 0.0, 3),
        "percentiles": percentiles,
    }


def _histogram(arr: np.ndarray, bins: int = 20) -> List[Dict[str, Any]]:
    if len(arr) < 2:
        return []
    counts, edges = np.histogram(arr, bins=min(bins, max(5, len(np.unique(arr)))))
    return [
        {
            "bin": f"{round(float(edges[i]), 2)}–{round(float(edges[i+1]), 2)}",
            "midpoint": round(float((edges[i] + edges[i + 1]) / 2.0), 3),
            "count": int(counts[i]),
        }
        for i in range(len(counts))
    ]


def run_statistical_analysis(customer_df: pd.DataFrame) -> Dict[str, Any]:
    if customer_df.empty:
        return {"distributions": [], "log_normal_test": {}, "clv_histogram": [], "log_clv_histogram": [], "qq_plot": []}

    distributions = [
        _describe_series(customer_df["predicted_clv"], "Predicted CLV"),
        _describe_series(customer_df["monetary_total"], "Customer Historical Revenue"),
        _describe_series(customer_df["frequency"], "Purchase Frequency"),
        _describe_series(customer_df["avg_order_value"], "Average Order Value (AOV)"),
    ]

    # Log-normality hypothesis testing on positive CLV values (or positive monetary_total if CLV has many zeros)
    pos_clv = customer_df["predicted_clv"][customer_df["predicted_clv"] > 0].astype(float).values
    target_label = "Predicted CLV (> 0)"
    if len(pos_clv) < 8:
        pos_clv = customer_df["monetary_total"][customer_df["monetary_total"] > 0].astype(float).values
        target_label = "Historical Revenue (> 0, fallback due to insufficient positive CLV values)"

    log_test: Dict[str, Any]
    qq_points: List[Dict[str, float]] = []
    raw_hist: List[Dict[str, Any]] = _histogram(pos_clv, bins=18)
    log_hist: List[Dict[str, Any]] = []

    if len(pos_clv) >= 8 and np.std(pos_clv) > 0:
        log_vals = np.log(pos_clv)
        log_hist = _histogram(log_vals, bins=18)

        # Primary formal normality test on log(X): Shapiro-Wilk for N <= 5000, D'Agostino-Pearson for N > 5000
        if len(log_vals) <= 5000:
            stat_val, p_val = stats.shapiro(log_vals)
            test_name = "Shapiro-Wilk Normality Test on ln(CLV)"
        else:
            stat_val, p_val = stats.normaltest(log_vals)
            test_name = "D'Agostino-Pearson K² Normality Test on ln(CLV)"

        # Also run Kolmogorov-Smirnov goodness-of-fit against fitted Normal(mu, sigma)
        mu = float(np.mean(log_vals))
        sigma = float(np.std(log_vals, ddof=1)) if len(log_vals) > 1 else 1e-6
        sigma = sigma if sigma > 1e-9 else 1e-6
        z_vals = (log_vals - mu) / sigma
        ks_stat, ks_p = stats.kstest(z_vals, stats.norm.cdf)

        alpha = 0.05
        is_lognormal = bool(p_val >= alpha)
        interpretation = (
            f"Since p = {p_val:.4f} >= {alpha}, we fail to reject H0: the log-transformed {target_label} data "
            f"is statistically consistent with a normal distribution (supporting approximate log-normality)."
            if is_lognormal
            else f"Since p = {p_val:.4e} < {alpha}, we reject H0: log({target_label}) exhibits statistically significant "
            f"departure from strict normality (common in heavy-tailed e-commerce spend with Pareto whales or zero-inflated peaks)."
        )

        log_test = {
            "sample_size": int(len(pos_clv)),
            "target_analyzed": target_label,
            "test_name": test_name,
            "null_hypothesis": f"H0: ln({target_label}) follows a Normal distribution (i.e., {target_label} is log-normal).",
            "alternative_hypothesis": f"H1: ln({target_label}) does not follow a Normal distribution.",
            "alpha": alpha,
            "test_statistic": round(float(stat_val), 5),
            "p_value": float(p_val),
            "ks_statistic": round(float(ks_stat), 5),
            "ks_p_value": float(ks_p),
            "log_mean": round(mu, 4),
            "log_std": round(sigma, 4),
            "reject_null": not is_lognormal,
            "is_lognormal": is_lognormal,
            "interpretation": interpretation,
        }

        # Q-Q Plot points (theoretical normal quantiles vs empirical log(CLV) quantiles)
        (osm, osr), _ = stats.probplot(log_vals, dist="norm")
        step = max(1, len(osm) // 120)
        qq_points = [
            {"theoretical": round(float(t), 4), "sample": round(float(s), 4)}
            for t, s in list(zip(osm, osr))[::step]
        ]
    else:
        log_test = {
            "sample_size": int(len(pos_clv)),
            "target_analyzed": target_label,
            "test_name": "Insufficient sample for log-normality test",
            "null_hypothesis": "H0: ln(CLV) is Normally distributed.",
            "alternative_hypothesis": "H1: ln(CLV) is not Normally distributed.",
            "alpha": 0.05,
            "test_statistic": None,
            "p_value": None,
            "reject_null": False,
            "is_lognormal": False,
            "interpretation": "At least 8 positive non-constant CLV values are needed to execute Shapiro-Wilk / KS testing.",
        }

    return {
        "distributions": distributions,
        "log_normal_test": log_test,
        "clv_histogram": raw_hist,
        "log_clv_histogram": log_hist,
        "qq_plot": qq_points,
    }
