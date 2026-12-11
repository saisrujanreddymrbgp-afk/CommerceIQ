# CommerceIQ System Architecture

## Overview

CommerceIQ is a full-stack Customer Intelligence & Constrained Discount Optimization platform with strict per-user workspace isolation.

## Component Layers

1. **Frontend (`frontend/`)**:
   - React 18 + TypeScript + Vite + Tailwind CSS + Recharts + Framer Motion.
   - Proxies `/api/*` requests to `http://127.0.0.1:8000` (configured in `frontend/vite.config.js`).
   - Session management via `localStorage` Bearer JWT tokens (`frontend/src/services/api.ts`, `frontend/src/hooks/useAuth.ts`).

2. **Backend API (`backend/main.py`, `backend/app/api/routes.py`)**:
   - FastAPI REST API with CORS middleware and lifespan initialization (`workspace_manager.initialize()`).
   - Pydantic v2 request validation (`backend/app/schemas/requests.py`).
   - PBKDF2-HMAC-SHA256 password hashing (200,000 iterations) and HMAC-SHA256 Bearer tokens (`backend/app/core/security.py`).

3. **Workspace & Persistence (`backend/app/services/workspace_service.py`, `backend/app/utils/database.py`)**:
   - Thread-safe per-user `UserWorkspace` instances keyed by `user_id`.
   - SQLite database (`data/commerceiq.db`) storing `users`, `user_datasets`, `saved_configs`, `identity_reviews`, `prediction_history`, and `cleaning_history`.

4. **ML & Data Science Modules**:
   - **Ingestion & Mapping** (`backend/app/ml/ingestion.py`): Reads CSV, multi-sheet XLSX/XLS, and ZIP; auto-suggests canonical column mappings; derives `OrderAmount = Quantity * Price` when needed.
   - **Data Cleaning** (`backend/app/ml/cleaning.py`): Audits missing values, exact duplicates, invalid dates/quantities/prices, and separates returns/cancellations.
   - **CLV Prediction** (`backend/app/ml/clv_engine.py`): Leak-free temporal cutoff split across 90/180/270-day horizons; benchmarks Median/Mean baselines, Linear, Ridge, Random Forest, HistGradientBoosting, and Gradient Boosting regressors.
   - **Customer Segmentation** (`backend/app/analytics/segmentation.py`): RFM + Predicted CLV segments.
   - **Statistical Testing** (`backend/app/analytics/statistics.py`): Descriptive moments, percentiles, Q-Q plot, Shapiro-Wilk / D'Agostino-Pearson & Kolmogorov-Smirnov log-normality tests.
   - **Entity Resolution** (`backend/app/analytics/duplicate_detection.py`): 4-level duplicate & PII fuzzy matching with manual review audit trail and honest anonymized-dataset disclosures.
   - **PCA Purchase Patterns** (`backend/app/analytics/pca_patterns.py`): TF-IDF + MiniBatchKMeans product grouping + PCA projection.
   - **Discount Optimization** (`backend/app/analytics/offers_optimizer.py`): Multiple-Choice Knapsack MILP (`scipy.optimize.milp`, HiGHS) with Greedy ROI baseline comparison/fallback.
   - **Report Exporter** (`backend/app/services/report_exporter.py`): CSV, Excel (`.xlsx`), and PDF exports.
