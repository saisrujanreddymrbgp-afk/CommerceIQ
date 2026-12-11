"""
CommerceIQ - Comprehensive Edge-Case Tests for Constrained Discount Optimization
"""

import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.analytics.offers_optimizer import optimize_discount_campaign


def run_edge_case_tests() -> None:
    # 1. Empty dataset
    try:
        optimize_discount_campaign(pd.DataFrame())
        raise AssertionError("Expected ValueError on empty DataFrame")
    except ValueError:
        pass

    # 2. Single customer
    one_cust = pd.DataFrame([{
        "Customer ID": "C1",
        "segment": "At Risk",
        "predicted_clv": 250.0,
        "monetary_total": 400.0,
        "avg_order_value": 100.0,
        "recency_days": 95.0,
    }])
    r_one = optimize_discount_campaign(one_cust, total_budget=500.0, max_discount_pct=20.0)
    assert r_one["summary"]["selected_customers_count"] == 1
    assert r_one["summary"]["estimated_campaign_cost"] <= 500.0

    # 3. Missing CLV predictions
    nan_cust = pd.DataFrame([{
        "Customer ID": "C_NAN",
        "segment": "At Risk",
        "predicted_clv": np.nan,
        "monetary_total": 300.0,
        "avg_order_value": 50.0,
        "recency_days": 60.0,
    }])
    r_nan = optimize_discount_campaign(nan_cust, total_budget=500.0)
    assert r_nan["summary"]["selected_customers_count"] == 0
    assert r_nan["summary"]["ineligible_customers"] == 1

    # 4. Zero budget & tiny budget below min offer
    sample_df = pd.DataFrame([
        {"Customer ID": f"C{i}", "segment": "At Risk", "predicted_clv": 200.0 + i * 20, "monetary_total": 400.0, "avg_order_value": 80.0, "recency_days": 85.0}
        for i in range(1, 21)
    ])
    r_zero = optimize_discount_campaign(sample_df, total_budget=0.0)
    assert r_zero["summary"]["selected_customers_count"] == 0
    assert r_zero["summary"]["estimated_campaign_cost"] == 0.0

    r_tiny = optimize_discount_campaign(sample_df, total_budget=0.05)
    assert r_tiny["summary"]["selected_customers_count"] == 0
    assert r_tiny["summary"]["estimated_campaign_cost"] == 0.0

    # 5. No eligible customers (min_purchase_amount too high)
    r_none = optimize_discount_campaign(sample_df, total_budget=1000.0, min_purchase_amount=1_000_000.0)
    assert r_none["summary"]["selected_customers_count"] == 0
    assert r_none["summary"]["eligible_customers"] == 0

    # 6. Invalid discount percentage
    try:
        optimize_discount_campaign(sample_df, max_discount_pct=95.0)
        raise AssertionError("Expected ValueError on max_discount_pct > 80")
    except ValueError:
        pass

    # 7. Missing profit margin & missing uplift assumptions
    r_no_margin = optimize_discount_campaign(sample_df, total_budget=400.0, assumed_margin_pct=None, assumed_uplift_pct=None)
    assert r_no_margin["summary"]["scenario_expected_profit"] is None
    assert r_no_margin["summary"]["estimated_campaign_cost"] <= 400.0
    assert r_no_margin["summary"]["selected_customers_count"] >= 1

    # 8. Budget sensitivity & max_discount_pct limit enforcement
    r_small_b = optimize_discount_campaign(sample_df, total_budget=150.0, max_discount_pct=15.0, discount_options=[5, 10, 15, 20])
    r_large_b = optimize_discount_campaign(sample_df, total_budget=1500.0, max_discount_pct=15.0, discount_options=[5, 10, 15, 20])
    assert r_small_b["summary"]["estimated_campaign_cost"] <= 150.0
    assert r_large_b["summary"]["estimated_campaign_cost"] <= 1500.0
    assert r_large_b["summary"]["selected_customers_count"] >= r_small_b["summary"]["selected_customers_count"]
    for row in r_large_b["selected_customers"]:
        assert 0.0 <= row["recommended_discount_pct"] <= 15.0

    # 9. NaN in non-CLV numeric columns (monetary_total, avg_order_value, recency_days)
    nan_cols_df = pd.DataFrame([
        {"Customer ID": "C_OK1", "segment": "At Risk", "predicted_clv": 300.0, "monetary_total": np.nan, "avg_order_value": np.nan, "recency_days": np.nan},
        {"Customer ID": "C_OK2", "segment": "Loyal Customers", "predicted_clv": 450.0, "monetary_total": 500.0, "avg_order_value": 100.0, "recency_days": 45.0},
    ])
    r_nan_cols = optimize_discount_campaign(nan_cols_df, total_budget=500.0, max_discount_pct=20.0)
    assert r_nan_cols["summary"]["selected_customers_count"] >= 1
    assert r_nan_cols["summary"]["estimated_campaign_cost"] <= 500.0

    # 10. Zero max_discount_pct
    r_zero_pct = optimize_discount_campaign(sample_df, total_budget=500.0, max_discount_pct=0.0)
    assert r_zero_pct["summary"]["selected_customers_count"] == 0
    assert "0%" in (r_zero_pct["status_note"] or "")

    print("ALL_DISCOUNT_EDGE_CASE_TESTS_PASSED")


if __name__ == "__main__":
    run_edge_case_tests()
