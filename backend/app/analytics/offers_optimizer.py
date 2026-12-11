"""
CommerceIQ - Personalized Offer Engine & Constrained Discount Optimizer
Uses Exact Mixed-Integer Linear Programming (SciPy HiGHS Multiple-Choice Knapsack)
and compares against a Greedy Heuristic Baseline.
Handles optional profit margin, optional uplift assumptions, minimum purchase thresholds,
zero/tiny budgets, single-customer datasets, and missing values safely.
"""

from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd
from scipy.optimize import Bounds, LinearConstraint, milp


# Transparent segment-level organic retention & simulated response assumptions
SIMULATED_SEGMENT_RESPONSE: Dict[str, Dict[str, float]] = {
    "Champions": {"base_retention": 0.90, "max_retention_lift": 0.05, "basket_elasticity": 0.20},
    "High Value": {"base_retention": 0.84, "max_retention_lift": 0.08, "basket_elasticity": 0.30},
    "Loyal Customers": {"base_retention": 0.72, "max_retention_lift": 0.16, "basket_elasticity": 0.45},
    "Potential Loyalists": {"base_retention": 0.56, "max_retention_lift": 0.24, "basket_elasticity": 0.60},
    "At Risk": {"base_retention": 0.28, "max_retention_lift": 0.36, "basket_elasticity": 0.85},
    "Low Value": {"base_retention": 0.42, "max_retention_lift": 0.26, "basket_elasticity": 0.65},
    "Inactive": {"base_retention": 0.16, "max_retention_lift": 0.34, "basket_elasticity": 0.80},
    "Regular": {"base_retention": 0.65, "max_retention_lift": 0.20, "basket_elasticity": 0.50},
}


def generate_personalized_offers(
    customer_df: pd.DataFrame,
    df_clean: Optional[pd.DataFrame] = None,
) -> Dict[str, Any]:
    if customer_df.empty:
        return {"offers": [], "total_customers": 0, "offer_distribution": [], "governance_note": ""}

    top_cat_map: Dict[str, str] = {}
    if df_clean is not None and not df_clean.empty:
        cat_col = "ProductCategory" if "ProductCategory" in df_clean.columns else "Description"
        top_cat_map = (
            df_clean.groupby("Customer ID")[cat_col]
            .agg(lambda s: str(s.mode().iloc[0])[:35] if not s.mode().empty else "General")
            .to_dict()
        )

    offers: List[Dict[str, Any]] = []
    for _, row in customer_df.iterrows():
        cid = str(row["Customer ID"])
        seg = str(row.get("segment", "Regular"))
        recency = float(row.get("recency_days", 0.0))
        freq = int(row.get("frequency", 1))
        monetary = float(row.get("monetary_total", 0.0))
        pred_clv = float(row.get("predicted_clv", 0.0))
        top_item = top_cat_map.get(cid, "Core Catalog")

        if seg == "Champions":
            offer_type = "Premium VIP Concierge & Early Access"
            suggested_disc = 0
            reason = (
                f"Top-tier Champion (Frequency={freq}, Recency={recency:.0f}d, Pred CLV={pred_clv:.2f}). "
                f"Reward organically with VIP early access rather than margin-cutting discounts."
            )
        elif seg == "High Value":
            offer_type = "Loyalty Tier Bonus & Bundle Perk"
            suggested_disc = 5
            reason = (
                f"High-Value customer (Spend={monetary:.2f}, Pred CLV={pred_clv:.2f}). "
                f"A modest 5% loyalty bundle around '{top_item}' reinforces retention."
            )
        elif seg == "Loyal Customers":
            offer_type = f"Category-Based Cross-Sell ({top_item})"
            suggested_disc = 8
            reason = (
                f"Steady Loyal buyer ({freq} orders, Recency={recency:.0f}d). "
                f"Recommend an 8% complementary category incentive paired with '{top_item}'."
            )
        elif seg == "Potential Loyalists":
            offer_type = "Second-Order Momentum Reward"
            suggested_disc = 10
            reason = (
                f"Recent buyer (Recency={recency:.0f}d) with {freq} orders. "
                f"A 10% next-order voucher encourages repeat purchase habit formation."
            )
        elif seg == "At Risk":
            offer_type = "Targeted Retention & Win-Back Offer"
            suggested_disc = 15
            reason = (
                f"Dormancy risk (Recency={recency:.0f}d, Historical={monetary:.2f}). "
                f"A 15% retention incentive targets reactivation while Pred CLV ({pred_clv:.2f}) remains recoverable."
            )
        elif seg == "Inactive":
            offer_type = "Re-Engagement Micro-Campaign"
            suggested_disc = 20
            reason = (
                f"Inactive account (Recency={recency:.0f}d, Freq={freq}). "
                f"A 20% single-use re-engagement promotion tests reactivation viability."
            )
        else:
            offer_type = "Basket-Threshold Unlock Offer"
            suggested_disc = 10
            reason = (
                f"Low-Value / occasional buyer (Spend={monetary:.2f}, Freq={freq}). "
                f"Offer 10% off orders above average basket value to protect unit margin."
            )

        offers.append({
            "customer_id": cid,
            "segment": seg,
            "predicted_clv": round(pred_clv, 2),
            "historical_spend": round(monetary, 2),
            "recency_days": round(recency, 1),
            "frequency": freq,
            "recommended_offer": offer_type,
            "suggested_discount_pct": suggested_disc,
            "top_affinity": top_item,
            "reason": reason,
        })

    offers.sort(key=lambda o: o["predicted_clv"], reverse=True)
    by_type: Dict[str, int] = {}
    for o in offers:
        by_type[o["recommended_offer"]] = by_type.get(o["recommended_offer"], 0) + 1

    return {
        "offers": offers[:200],
        "total_customers": len(offers),
        "offer_distribution": [{"offer_type": k, "count": v} for k, v in by_type.items()],
        "governance_note": (
            "Offer recommendations are explainable heuristic decision rules derived from RFM & Predicted CLV. "
            "Actual sales lift requires controlled A/B campaign experimentation."
        ),
    }


def _safe_float(val: Any, default: float = 0.0) -> float:
    if val is None or pd.isna(val):
        return default
    try:
        f = float(val)
        return f if np.isfinite(f) else default
    except (TypeError, ValueError):
        return default


def _evaluate_tier_economics(
    row: pd.Series,
    tier_pct: float,
    margin_pct: Optional[float],
    uplift_override_pct: Optional[float],
    max_discount_per_customer: Optional[float],
) -> Dict[str, float]:
    seg = str(row.get("segment", "Regular"))
    pred_clv = max(0.0, _safe_float(row.get("predicted_clv"), 0.0))
    hist_spend = max(0.0, _safe_float(row.get("monetary_total"), 0.0))
    base_rev = max(pred_clv, hist_spend * 0.25, 1.0)

    assump = SIMULATED_SEGMENT_RESPONSE.get(seg, SIMULATED_SEGMENT_RESPONSE["Regular"])
    base_ret = assump["base_retention"]
    d_dec = tier_pct / 100.0

    if uplift_override_pct is not None:
        # Blend user-supplied uplift with diminishing returns by discount depth
        uplift_factor = (uplift_override_pct / 100.0) * min(1.3, (d_dec / 0.15) ** 0.75)
        expected_rev = base_rev * (base_ret + (1.0 - base_ret) * min(0.85, uplift_factor))
    else:
        dose = (d_dec / 0.25) ** 0.7
        new_ret = min(0.95, base_ret + assump["max_retention_lift"] * dose)
        basket_lift = min(0.25, assump["basket_elasticity"] * d_dec)
        expected_rev = base_rev * new_ret * (1.0 + basket_lift)

    base_expected_rev = base_rev * base_ret
    inc_rev = max(0.0, expected_rev - base_expected_rev)

    disc_amt = expected_rev * d_dec
    if max_discount_per_customer is not None and max_discount_per_customer > 0:
        disc_amt = min(disc_amt, float(max_discount_per_customer))

    if margin_pct is not None:
        m_dec = margin_pct / 100.0
        expected_profit = (expected_rev * m_dec) - disc_amt
        base_profit = base_expected_rev * m_dec
        inc_profit = expected_profit - base_profit
        obj_value = inc_profit
    else:
        expected_profit = None
        inc_profit = None
        # When profit margin is unavailable, maximize net incremental revenue minus discount cost
        obj_value = inc_rev - disc_amt

    return {
        "base_rev": base_rev,
        "expected_rev": expected_rev,
        "inc_rev": inc_rev,
        "disc_amt": disc_amt,
        "expected_profit": expected_profit,
        "inc_profit": inc_profit,
        "obj_value": obj_value,
    }


def optimize_discount_campaign(
    customer_df: pd.DataFrame,
    total_budget: float = 5000.0,
    max_discount_pct: float = 25.0,
    min_purchase_amount: Optional[float] = 0.0,
    discount_options: Optional[List[float]] = None,
    assumed_margin_pct: Optional[float] = 35.0,
    assumed_uplift_pct: Optional[float] = None,
    max_discount_per_customer: Optional[float] = None,
    target_segments: Optional[List[str]] = None,
    target_customer_ids: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Budget-constrained Multiple-Choice Knapsack Optimizer using SciPy MILP (HiGHS)
    with a Greedy Heuristic Baseline for comparison.
    """
    if customer_df is None or customer_df.empty:
        raise ValueError("No customer records available. Please upload and process a dataset first.")

    if total_budget < 0:
        raise ValueError("Total discount budget cannot be negative.")
    if max_discount_pct < 0 or max_discount_pct > 80:
        raise ValueError("Maximum discount percentage must be between 0% and 80%.")

    raw_tiers = discount_options if discount_options else [5.0, 10.0, 15.0, 20.0]
    valid_tiers = sorted({round(float(t), 2) for t in raw_tiers if 0.0 < float(t) <= float(max_discount_pct)})
    if not valid_tiers and max_discount_pct > 0:
        valid_tiers = [round(float(max_discount_pct), 2)]

    df = customer_df.copy()
    if "Customer ID" not in df.columns:
        raise ValueError("Customer ID column is missing from processed customer table.")

    # Filter by target customer IDs if specified
    if target_customer_ids:
        id_set = {str(cid).strip() for cid in target_customer_ids if str(cid).strip()}
        if id_set:
            df = df[df["Customer ID"].astype(str).isin(id_set)].copy()

    # Filter by target segments
    if target_segments and "ALL" not in target_segments:
        df = df[df["segment"].isin(target_segments)].copy()

    min_purch = float(min_purchase_amount or 0.0)
    margin_provided = assumed_margin_pct is not None

    # Evaluate eligibility and candidate options per customer
    eligible_rows: List[pd.Series] = []
    ineligible_records: List[Dict[str, Any]] = []

    for _, row in df.iterrows():
        cid = str(row["Customer ID"])
        hist_spend = _safe_float(row.get("monetary_total"), 0.0)
        pred_clv = _safe_float(row.get("predicted_clv"), 0.0)
        aov = _safe_float(row.get("avg_order_value"), 0.0)
        recency = _safe_float(row.get("recency_days"), 0.0)
        seg = str(row.get("segment", "Regular"))

        if pd.isna(row.get("predicted_clv")) or not np.isfinite(float(row.get("predicted_clv"))):
            ineligible_records.append({
                "customer_id": cid, "segment": seg, "predicted_clv": 0.0,
                "recommended_discount_pct": 0.0, "estimated_discount_amount": 0.0,
                "estimated_expected_revenue": 0.0,
                "estimated_expected_profit": 0.0 if margin_provided else None,
                "eligibility": "Ineligible",
                "reason": "Missing CLV prediction for this customer.",
            })
            continue

        if min_purch > 0 and max(aov, hist_spend) < min_purch:
            ineligible_records.append({
                "customer_id": cid, "segment": seg, "predicted_clv": round(pred_clv, 2),
                "recommended_discount_pct": 0.0, "estimated_discount_amount": 0.0,
                "estimated_expected_revenue": round(pred_clv, 2),
                "estimated_expected_profit": round(pred_clv * (assumed_margin_pct / 100.0), 2) if margin_provided else None,
                "eligibility": "Ineligible",
                "reason": f"Does not meet minimum purchase threshold ({min_purch:.2f}).",
            })
            continue

        if seg == "Champions" and recency <= 30:
            ineligible_records.append({
                "customer_id": cid, "segment": seg, "predicted_clv": round(pred_clv, 2),
                "recommended_discount_pct": 0.0, "estimated_discount_amount": 0.0,
                "estimated_expected_revenue": round(pred_clv, 2),
                "estimated_expected_profit": round(pred_clv * (assumed_margin_pct / 100.0), 2) if margin_provided else None,
                "eligibility": "Excluded (Anti-Cannibalization)",
                "reason": "Active Champion (recency <= 30d); likely to purchase organically without discount.",
            })
            continue

        eligible_rows.append(row)

    # Build Multiple-Choice Knapsack options: each (customer i, tier k) with positive objective
    # Cap MILP candidate pool to top 600 by predicted_clv for instant sub-second solve on 1M-row datasets
    eligible_rows.sort(key=lambda r: _safe_float(r.get("predicted_clv"), 0.0), reverse=True)
    opt_pool = eligible_rows[:600]

    options: List[Dict[str, Any]] = []
    cust_to_opt_indices: Dict[str, List[int]] = {}
    best_tier_per_cust: Dict[str, Dict[str, Any]] = {}

    for row in opt_pool:
        cid = str(row["Customer ID"])
        seg = str(row.get("segment", "Regular"))
        pred_clv = _safe_float(row.get("predicted_clv"), 0.0)

        for tier in valid_tiers:
            # Guard margin floor: don't recommend discount > assumed margin if margin is provided
            if margin_provided and tier >= float(assumed_margin_pct):
                continue
            econ = _evaluate_tier_economics(row, tier, assumed_margin_pct, assumed_uplift_pct, max_discount_per_customer)
            if econ["disc_amt"] <= 0 or econ["obj_value"] <= 0:
                continue

            opt_idx = len(options)
            opt_record = {
                "customer_id": cid,
                "segment": seg,
                "predicted_clv": round(pred_clv, 2),
                "tier_pct": tier,
                "disc_amt": round(econ["disc_amt"], 2),
                "expected_rev": round(econ["expected_rev"], 2),
                "expected_profit": round(econ["expected_profit"], 2) if econ["expected_profit"] is not None else None,
                "inc_rev": round(econ["inc_rev"], 2),
                "inc_profit": round(econ["inc_profit"], 2) if econ["inc_profit"] is not None else None,
                "obj_value": float(econ["obj_value"]),
                "roi_ratio": round(econ["obj_value"] / max(econ["disc_amt"], 0.01), 3),
            }
            options.append(opt_record)
            cust_to_opt_indices.setdefault(cid, []).append(opt_idx)

            prev = best_tier_per_cust.get(cid)
            if prev is None or opt_record["roi_ratio"] > prev["roi_ratio"]:
                best_tier_per_cust[cid] = opt_record

    # 1. Greedy Baseline (best ROI tier per customer, packed until budget runs out)
    greedy_candidates = sorted(best_tier_per_cust.values(), key=lambda x: (x["roi_ratio"], x["predicted_clv"]), reverse=True)
    greedy_spent = 0.0
    greedy_selected: List[Dict[str, Any]] = []
    for gc in greedy_candidates:
        if greedy_spent + gc["disc_amt"] <= total_budget:
            greedy_spent += gc["disc_amt"]
            greedy_selected.append(gc)

    # 2. Exact SciPy HiGHS MILP (Multiple-Choice Knapsack)
    selected_opts: List[Dict[str, Any]] = []
    spent = 0.0
    opt_method = "SciPy MILP (HiGHS Multiple-Choice Knapsack)"
    note_msg: Optional[str] = None

    min_possible_cost = min((o["disc_amt"] for o in options), default=0.0)

    if max_discount_pct <= 0:
        opt_method = "No Allocation (0% Max Discount)"
        note_msg = "Maximum discount percentage is 0%. Increase Max Discount (%) to evaluate offers."
    elif total_budget <= 0:
        opt_method = "No Allocation (Zero Budget)"
        note_msg = "Total discount budget is 0. No discounts can be allocated."
    elif not options:
        opt_method = "No Positive-ROI Offers"
        note_msg = "No eligible customers yielded positive expected value under the configured discount options and margin."
    elif total_budget < min_possible_cost:
        opt_method = "Budget Below Minimum Offer Cost"
        note_msg = f"Total budget ({total_budget:.2f}) is lower than the smallest eligible discount ({min_possible_cost:.2f})."
    else:
        try:
            n_vars = len(options)
            c_obj = -np.array([o["obj_value"] for o in options], dtype=float)
            costs = np.array([o["disc_amt"] for o in options], dtype=float)

            # Constraints:
            # Row 0: sum(cost_j * x_j) <= total_budget
            # Rows 1..K: for each customer i, sum_{j in cust_i} x_j <= 1
            n_cust_constrs = len(cust_to_opt_indices)
            A = np.zeros((1 + n_cust_constrs, n_vars), dtype=float)
            A[0, :] = costs
            for r_idx, (_, idx_list) in enumerate(cust_to_opt_indices.items(), start=1):
                A[r_idx, idx_list] = 1.0
            ub = np.ones(1 + n_cust_constrs, dtype=float)
            ub[0] = float(total_budget)

            res = milp(
                c=c_obj,
                integrality=np.ones(n_vars, dtype=int),
                bounds=Bounds(lb=0, ub=1),
                constraints=LinearConstraint(A, lb=-np.inf, ub=ub),
            )
            if res.success and res.x is not None:
                for idx, val in enumerate(res.x):
                    if val > 0.5:
                        selected_opts.append(options[idx])
                        spent += options[idx]["disc_amt"]
            else:
                opt_method = "Greedy Baseline Fallback (MILP did not converge)"
                selected_opts = greedy_selected
                spent = greedy_spent
        except Exception:
            opt_method = "Greedy Baseline Fallback (MILP exception)"
            selected_opts = greedy_selected
            spent = greedy_spent

    selected_map = {o["customer_id"]: o for o in selected_opts}
    customer_rows: List[Dict[str, Any]] = []

    for o in selected_opts:
        profit_txt = f", est. profit +{o['inc_profit']:.2f}" if o["inc_profit"] is not None else ""
        customer_rows.append({
            "customer_id": o["customer_id"],
            "segment": o["segment"],
            "predicted_clv": o["predicted_clv"],
            "recommended_discount_pct": o["tier_pct"],
            "estimated_discount_amount": o["disc_amt"],
            "estimated_expected_revenue": o["expected_rev"],
            "estimated_expected_profit": o["expected_profit"],
            "eligibility": "Selected (Optimized)",
            "reason": f"Allocated {o['tier_pct']}% discount (ROI {o['roi_ratio']}x, est. revenue {o['expected_rev']:.2f}{profit_txt}) within budget.",
        })

    # Include eligible but unallocated (budget-constrained) customers transparently
    unallocated_rows: List[Dict[str, Any]] = []
    for row in eligible_rows:
        cid = str(row["Customer ID"])
        if cid in selected_map:
            continue
        pred_clv = _safe_float(row.get("predicted_clv"), 0.0)
        unallocated_rows.append({
            "customer_id": cid,
            "segment": str(row.get("segment", "Regular")),
            "predicted_clv": round(pred_clv, 2),
            "recommended_discount_pct": 0.0,
            "estimated_discount_amount": 0.0,
            "estimated_expected_revenue": round(pred_clv, 2),
            "estimated_expected_profit": round(pred_clv * (assumed_margin_pct / 100.0), 2) if margin_provided else None,
            "eligibility": "Eligible (Not Funded)",
            "reason": "Eligible, but budget cap prioritized higher-ROI customers." if total_budget > 0 else "Zero budget configured.",
        })

    export_rows = customer_rows + unallocated_rows + ineligible_records
    display_rows = customer_rows + unallocated_rows[:200] + ineligible_records[:100]

    total_exp_rev = round(sum(o["expected_rev"] for o in selected_opts), 2)
    total_inc_rev = round(sum(o["inc_rev"] for o in selected_opts), 2)
    total_exp_profit = round(sum(o["expected_profit"] for o in selected_opts if o["expected_profit"] is not None), 2) if margin_provided else None
    total_inc_profit = round(sum(o["inc_profit"] for o in selected_opts if o["inc_profit"] is not None), 2) if margin_provided else None

    greedy_exp_rev = round(sum(o["expected_rev"] for o in greedy_selected), 2)
    greedy_inc_val = round(sum(o["obj_value"] for o in greedy_selected), 2)
    milp_inc_val = round(sum(o["obj_value"] for o in selected_opts), 2)

    # Discount distribution for chart
    tier_counts: Dict[str, int] = {}
    for o in selected_opts:
        lbl = f"{o['tier_pct']}%"
        tier_counts[lbl] = tier_counts.get(lbl, 0) + 1
    discount_distribution = [{"discount_tier": k, "customers": v} for k, v in sorted(tier_counts.items(), key=lambda kv: float(kv[0].rstrip("%")))]

    # Before vs After Scenario Comparison
    baseline_no_disc_rev = round(sum(max(_safe_float(r.get("predicted_clv"), 0.0), _safe_float(r.get("monetary_total"), 0.0) * 0.25, 1.0) * SIMULATED_SEGMENT_RESPONSE.get(str(r.get("segment", "Regular")), SIMULATED_SEGMENT_RESPONSE["Regular"])["base_retention"] for r in opt_pool), 2)
    baseline_no_disc_profit = round(baseline_no_disc_rev * (assumed_margin_pct / 100.0), 2) if margin_provided else None

    scenarios = [
        {
            "scenario": "Before (No Discounts)",
            "customers_reached": 0,
            "campaign_cost": 0.0,
            "expected_revenue": baseline_no_disc_rev,
            "expected_profit": baseline_no_disc_profit,
        },
        {
            "scenario": "After (MILP Optimized)",
            "customers_reached": len(selected_opts),
            "campaign_cost": round(spent, 2),
            "expected_revenue": round(baseline_no_disc_rev + total_inc_rev, 2),
            "expected_profit": round((baseline_no_disc_profit or 0.0) + (total_inc_profit or 0.0), 2) if margin_provided else None,
        },
    ]

    budget_util = round((spent / total_budget) * 100.0, 2) if total_budget > 0 else 0.0

    return {
        "optimization_method": opt_method,
        "status_note": note_msg,
        "selected_customers": display_rows,
        "export_customers": export_rows,
        "discount_distribution": discount_distribution,
        "baseline_comparison": [
            {
                "method": "MILP Optimal (SciPy HiGHS)",
                "customers_selected": len(selected_opts),
                "budget_used": round(spent, 2),
                "expected_revenue": total_exp_rev,
                "net_objective_value": milp_inc_val,
            },
            {
                "method": "Greedy Heuristic Baseline",
                "customers_selected": len(greedy_selected),
                "budget_used": round(greedy_spent, 2),
                "expected_revenue": greedy_exp_rev,
                "net_objective_value": greedy_inc_val,
            },
        ],
        "summary": {
            "eligible_customers": len(eligible_rows),
            "ineligible_customers": len(ineligible_records),
            "selected_customers_count": len(selected_opts),
            "excluded_by_budget_count": max(0, len(eligible_rows) - len(selected_opts)),
            "total_budget": round(float(total_budget), 2),
            "estimated_campaign_cost": round(spent, 2),
            "budget_remaining": round(max(0.0, float(total_budget) - spent), 2),
            "budget_utilization_pct": budget_util,
            "scenario_expected_revenue": total_exp_rev,
            "scenario_incremental_revenue": total_inc_rev,
            "scenario_expected_profit": total_exp_profit,
            "scenario_incremental_profit": total_inc_profit,
        },
        "scenarios": scenarios,
        "assumptions": {
            "max_discount_pct": max_discount_pct,
            "min_purchase_amount": min_purch,
            "discount_options": valid_tiers,
            "assumed_margin_pct": assumed_margin_pct,
            "assumed_uplift_pct": assumed_uplift_pct if assumed_uplift_pct is not None else "Segment-level simulated elasticity",
            "max_discount_per_customer": max_discount_per_customer,
            "target_segments": target_segments or ["ALL"],
            "formula": (
                "Maximize sum_{i,k} obj_{i,k} * x_{i,k} subject to sum_{i,k} cost_{i,k} * x_{i,k} <= Budget "
                "and sum_k x_{i,k} <= 1 (x_{i,k} in {0, 1})."
            ),
            "causal_disclaimer": (
                "Expected revenue and profit are scenario simulations using your configured margin and simulated "
                "uplift assumptions—not experimentally proven causal campaign effects."
            ),
        },
    }
