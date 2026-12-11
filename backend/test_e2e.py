"""
CommerceIQ - Comprehensive End-to-End Integration Test Suite
Tests auth, user isolation, CSV & multi-sheet Excel reading, column mapping,
data cleaning, 4-level duplicate detection, 90/180/270d CLV models, segmentation,
SciPy log-normal hypothesis test, TF-IDF + PCA, offers, discount optimization,
and CSV / Excel / PDF report exports.
"""

import io
import os
import subprocess
import sys
import time

import pandas as pd
import requests

BASE_URL = "http://127.0.0.1:8011"
BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))


def wait_ready(timeout: float = 30.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            r = requests.get(f"{BASE_URL}/health", timeout=2)
            if r.status_code == 200:
                return
        except Exception:
            pass
        time.sleep(0.4)
    raise RuntimeError("Backend did not start in time.")


def run_tests() -> None:
    log_path = os.path.join(BACKEND_DIR, "uvicorn_test.log")
    log_file = open(log_path, "w", encoding="utf-8")
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8011"],
        cwd=BACKEND_DIR,
        stdout=log_file,
        stderr=subprocess.STDOUT,
    )
    try:
        try:
            wait_ready(timeout=45.0)
        except Exception:
            log_file.flush()
            with open(log_path, "r", encoding="utf-8", errors="replace") as f:
                print("=== UVICORN LOG ===\n" + f.read())
            raise

        # 1. Auth: Demo login + Signup + Login + User Isolation
        r = requests.post(f"{BASE_URL}/auth/demo", timeout=20)
        assert r.status_code == 200, r.text
        demo_token = r.json()["access_token"]
        demo_headers = {"Authorization": f"Bearer {demo_token}"}

        unique_email = f"tester_{int(time.time())}@commerceiq.ai"
        rs = requests.post(
            f"{BASE_URL}/auth/signup",
            json={"name": "Test User", "email": unique_email, "password": "Password123"},
            timeout=20,
        )
        assert rs.status_code == 200, rs.text
        user_token = rs.json()["access_token"]
        user_headers = {"Authorization": f"Bearer {user_token}"}

        # 2. Multi-sheet Excel upload with PII columns & Qty * Price derived Revenue
        df_s1 = pd.DataFrame([
            {"Buyer_ID": f"C{(i % 18) + 1:03d}", "OrderDate": f"2025-0{(i % 5) + 1}-{(i % 25) + 1:02d}", "InvoiceNo": f"INV{100 + i}",
             "SKU": f"SKU{i % 6}", "ProductTitle": f"Wireless Bluetooth Speaker Model {i % 6}", "Qty": (i % 3) + 1, "SellingPrice": 25.0 + (i % 5) * 10,
             "Email": f"buyer{(i % 15) + 1}@shop.com", "FullName": f"Buyer {(i % 15) + 1}", "Country": "India"}
            for i in range(1, 55)
        ])
        # Inject exact duplicate + cancellation + zero price
        df_s2 = pd.DataFrame([
            df_s1.iloc[0].to_dict(),
            {"Buyer_ID": "C001", "OrderDate": "2025-06-05", "InvoiceNo": "C999", "SKU": "SKU1", "ProductTitle": "Wireless Bluetooth Speaker Model 1",
             "Qty": -1, "SellingPrice": 25.0, "Email": "buyer1@shop.com", "FullName": "Buyer 1", "Country": "India"},
            {"Buyer_ID": "C002", "OrderDate": "2025-06-06", "InvoiceNo": "INV998", "SKU": "SKU2", "ProductTitle": "Leather Travel Bag",
             "Qty": 2, "SellingPrice": 0.0, "Email": "buyer2@shop.com", "FullName": "Buyer 2", "Country": "India"},
        ])
        xl_buf = io.BytesIO()
        with pd.ExcelWriter(xl_buf, engine="openpyxl") as writer:
            df_s1.to_excel(writer, sheet_name="H1_2025", index=False)
            df_s2.to_excel(writer, sheet_name="H2_2025", index=False)
        xl_buf.seek(0)

        ru = requests.post(
            f"{BASE_URL}/datasets/upload",
            headers=user_headers,
            files={"file": ("multi_sheet_pii_test.xlsx", xl_buf.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            data={"horizon_days": "90"},
            timeout=30,
        )
        assert ru.status_code == 200, ru.text
        prof = ru.json()["profile"]
        assert prof["is_valid_for_clv"] is True
        assert prof["exact_duplicate_rows"] >= 1

        # Verify user isolation: demo user must NOT see Test User's private upload
        rd_demo = requests.get(f"{BASE_URL}/datasets", headers=demo_headers, timeout=45)
        demo_names = [d["filename"] for d in rd_demo.json()["datasets"]]
        assert "multi_sheet_pii_test.xlsx" not in demo_names, "Dataset isolation violated!"

        # 3. Overview, Cleaning, CLV Horizons (90, 180, 270), Models, Segmentation
        ov = requests.get(f"{BASE_URL}/overview", headers=user_headers, timeout=15)
        assert ov.status_code == 200 and ov.json()["ready"] is True

        cl_status = requests.get(f"{BASE_URL}/cleaning/status", headers=user_headers, timeout=15)
        assert cl_status.status_code == 200
        cl_apply = requests.post(
            f"{BASE_URL}/cleaning/apply",
            headers=user_headers,
            json={"remove_exact_duplicates": True, "drop_missing_customer_id": True, "drop_invalid_dates": True, "separate_cancellations": True, "remove_invalid_qty_price": True},
            timeout=30,
        )
        assert cl_apply.status_code == 200 and cl_apply.json()["report"]["returns_and_cancellations_count"] >= 1

        for h in (90, 180, 270):
            tr = requests.post(f"{BASE_URL}/clv/train", headers=user_headers, json={"horizon_days": h}, timeout=30)
            assert tr.status_code == 200, tr.text
            p = tr.json()["performance"]
            assert len(p["metrics"]) == 7
            assert len(p["target_transform_comparison"]) == 2
            assert len(p["rolling_validation"]) >= 1

        custs = requests.get(f"{BASE_URL}/clv/customers", headers=user_headers, timeout=15).json()["customers"]
        assert len(custs) >= 10
        cid = custs[0]["customer_id"]
        pred = requests.post(f"{BASE_URL}/clv/predict", headers=user_headers, json={"customer_id": cid}, timeout=15)
        assert pred.status_code == 200 and pred.json()["predicted_clv"] >= 0

        seg = requests.get(f"{BASE_URL}/segmentation", headers=user_headers, timeout=15)
        assert seg.status_code == 200 and seg.json()["total_customers"] >= 10

        # 4. Statistical Log-Normal Test
        st = requests.get(f"{BASE_URL}/statistics", headers=user_headers, timeout=15)
        assert st.status_code == 200
        lnt = st.json()["log_normal_test"]
        assert lnt["p_value"] is not None and "null_hypothesis" in lnt

        # 5. 4-Level Duplicate Detection (with PII entity resolution + manual review)
        r_dup = requests.get(f"{BASE_URL}/duplicates", headers=user_headers, timeout=15)
        assert r_dup.status_code == 200, (r_dup.status_code, r_dup.text)
        dups = r_dup.json()
        assert dups["report"]["exact_duplicates"] >= 1
        assert dups["report"]["has_real_pii"] is True
        if dups["customer_matches"]:
            mid = dups["customer_matches"][0]["match_id"]
            rev = requests.post(f"{BASE_URL}/duplicates/review", headers=user_headers, json={"match_id": mid, "status": "approved"}, timeout=15)
            assert rev.status_code == 200

        # Also test Online Retail II (no PII) on demo user
        dups_demo = requests.get(f"{BASE_URL}/duplicates", headers=demo_headers, timeout=15).json()
        assert dups_demo["report"]["has_real_pii"] is False
        assert dups_demo["report"]["limitation_notice"] is not None

        # 6. TF-IDF + MiniBatchKMeans + PCA
        pca = requests.get(f"{BASE_URL}/patterns/pca", headers=user_headers, timeout=15).json()
        assert len(pca["explained_variance"]) >= 1
        assert len(pca["product_groups"]) >= 1

        # 7. Personalized Offers & Discount Optimization
        off = requests.get(f"{BASE_URL}/offers", headers=user_headers, timeout=15).json()
        assert len(off["offers"]) >= 10
        dopt = requests.post(
            f"{BASE_URL}/discounts/optimize",
            headers=user_headers,
            json={"total_budget": 1000, "max_discount_pct": 20, "discount_options": [5, 10, 15, 20], "assumed_margin_pct": 35, "target_segments": ["ALL"]},
            timeout=15,
        ).json()
        assert dopt["summary"]["estimated_campaign_cost"] <= 1000.0
        assert dopt["summary"]["selected_customers_count"] >= 1
        assert len(dopt["baseline_comparison"]) == 2

        # 8. Reports (CSV, XLSX, PDF)
        for fmt in ("csv", "xlsx", "pdf"):
            rr = requests.get(f"{BASE_URL}/reports/download?report_type=clv_predictions&format={fmt}", headers=user_headers, timeout=20)
            assert rr.status_code == 200 and len(rr.content) > 100, f"Failed report export {fmt}"

        # 9. Invalid / Unmapped Dataset Handling + Manual Column Mapping Recovery
        weird_csv = (
            "alpha_col,beta_col,gamma_col\n"
            + "\n".join(f"U{(i % 12) + 1:02d},2025-0{(i % 5) + 1}-15,{50 + i * 5}" for i in range(1, 35))
        ).encode("utf-8")
        ri = requests.post(
            f"{BASE_URL}/datasets/upload",
            headers=user_headers,
            files={"file": ("weird_headers.csv", weird_csv, "text/csv")},
            data={"horizon_days": "90"},
            timeout=20,
        )
        assert ri.status_code == 200, ri.text
        assert ri.json()["profile"]["is_valid_for_clv"] is False
        assert len(ri.json()["profile"]["missing_required_fields"]) >= 1

        rm = requests.post(
            f"{BASE_URL}/datasets/mapping",
            headers=user_headers,
            json={"column_mapping": {"Customer ID": "alpha_col", "InvoiceDate": "beta_col", "OrderAmount": "gamma_col"}},
            timeout=30,
        )
        assert rm.status_code == 200, rm.text
        assert rm.json()["profile"]["is_valid_for_clv"] is True
        assert rm.json()["overview"]["ready"] is True

        # 10. Print Observed Online Retail II (demo user) Metrics for Quality Report
        ov_demo = requests.get(f"{BASE_URL}/overview", headers=demo_headers, timeout=15).json()
        cl_demo = requests.get(f"{BASE_URL}/cleaning/status", headers=demo_headers, timeout=15).json()["report"]
        mod_demo = requests.get(f"{BASE_URL}/clv/models", headers=demo_headers, timeout=15).json()
        print("DEMO_KPI:", ov_demo["kpis"])
        print("DEMO_CLEAN:", {k: cl_demo[k] for k in ("original_rows", "cleaned_rows", "removed_rows", "returns_and_cancellations_count", "quality_score_before", "quality_score_after", "revenue_formula_match_pct")})
        print("DEMO_MODELS_90D:", mod_demo["best_model_name"], mod_demo["metrics"])
        print("DEMO_ROLLING_90D:", mod_demo["rolling_validation"])
        print("DEMO_LOG1P_90D:", mod_demo["target_transform_comparison"])
        for h in (180, 270):
            m_h = requests.post(f"{BASE_URL}/clv/train", headers=demo_headers, json={"horizon_days": h}, timeout=30).json()["performance"]
            print(f"DEMO_MODELS_{h}D:", m_h["best_model_name"], [x for x in m_h["metrics"] if x["is_best"] or x["is_baseline"]])

        # Also evaluate on dataset_1_varied_segments_clean.csv (1,959 customers with varied segments)
        rs_v = requests.post(f"{BASE_URL}/datasets/select", headers=demo_headers, json={"filename": "dataset_1_varied_segments_clean.csv", "horizon_days": 90}, timeout=45)
        assert rs_v.status_code == 200, rs_v.text
        mod_v = requests.get(f"{BASE_URL}/clv/models", headers=demo_headers, timeout=15).json()
        print("VARIED_90D:", mod_v["best_model_name"], mod_v["metrics"])
        # Restore sample_online_retail.csv
        requests.post(f"{BASE_URL}/datasets/select", headers=demo_headers, json={"filename": "sample_online_retail.csv", "horizon_days": 90}, timeout=30)
        print("DEMO_DUPS:", dups_demo["report"])

        print("ALL_22_E2E_AND_EDGE_CASE_TESTS_PASSED")
    except Exception:
        log_file.flush()
        with open(log_path, "r", encoding="utf-8", errors="replace") as f:
            print("=== UVICORN LOG ===\n" + f.read())
        raise
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
        log_file.close()
        if os.path.exists(log_path):
            os.remove(log_path)


if __name__ == "__main__":
    run_tests()
