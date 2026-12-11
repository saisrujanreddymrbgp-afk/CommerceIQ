# CommerceIQ

**An intelligent e-commerce analytics platform using machine learning and data science to predict Customer Lifetime Value, identify duplicate customer identities, analyze purchasing patterns using PCA, perform statistical distribution testing, and optimize personalized discounts under budget constraints.**

> **Topics:** `machine-learning` · `data-science` · `customer-lifetime-value` · `ecommerce` · `python` · `react` · `fastapi` · `scikit-learn` · `pca` · `discount-optimization`

---

## Table of Contents

- [Problem Statement & Motivation](#problem-statement--motivation)
- [Five Core Research Objectives](#five-core-research-objectives)
- [Key Features](#key-features)
- [System Architecture](#system-architecture)
- [Technology Stack](#technology-stack)
- [Project Folder Structure](#project-folder-structure)
- [Installation & Startup Instructions](#installation--startup-instructions)
- [API Documentation](#api-documentation)
- [Dataset Upload & Supported Formats](#dataset-upload--supported-formats)
- [Machine Learning & Analytical Methodologies](#machine-learning--analytical-methodologies)
- [Testing Instructions](#testing-instructions)
- [Limitations](#limitations)
- [Future Enhancements](#future-enhancements)
- [Author & Academic Project Information](#author--academic-project-information)
- [License](#license)

---

## Problem Statement & Motivation

E-commerce businesses collect high-volume transactional data but often rely on static heuristics or fragmented spreadsheets when making retention, segmentation, and promotional budget decisions. Without leak-free predictive modeling, duplicate identity auditing, and mathematical budget optimization:

- Marketing teams over-discount high-intent organic buyers (**margin cannibalization**) while under-investing in recoverable at-risk customers.
- Dirty transaction logs, returns/cancellations, and duplicate customer records distort lifetime value estimates.
- Generic promotional rules ignore statistical spend skew, product-category affinity, and hard campaign budget caps.

**CommerceIQ** unifies ingestion, data cleaning, predictive CLV modeling, statistical testing, entity resolution, PCA pattern discovery, and constrained discount optimization into a single full-stack platform.

---

## Five Core Research Objectives

1. **Customer Lifetime Value (CLV) Prediction using Machine Learning Regression**  
   Forecast future customer revenue over configurable **90-, 180-, and 270-day** horizons using leak-free temporal splitting and RFM + cadence features.
2. **Statistical Testing for Log-Normality of CLV**  
   Evaluate whether customer spend and predicted CLV follow a log-normal distribution using descriptive moments, percentiles, Q-Q plots, and formal **Shapiro-Wilk / D'Agostino-Pearson & Kolmogorov-Smirnov** tests.
3. **Customer Entity Resolution for Duplicate Identity Detection**  
   Identify exact row duplicates, suspicious repeated invoice-product lines, and PII-aware fuzzy customer matches (Email, Phone, Name, Address) with human-in-the-loop review, while explicitly disclosing limitations on anonymized datasets.
4. **Principal Component Analysis (PCA) for Purchasing Patterns**  
   Group product descriptions via **TF-IDF + MiniBatchKMeans** (when explicit categories are absent), construct a Customer × Product Group spend matrix, and project customer purchasing archetypes using **PCA**.
5. **Budget-Constrained Personalized Discount Optimization**  
   Formulate promotional allocation as a **Multiple-Choice Knapsack** problem solved with **SciPy HiGHS MILP** (benchmarked against a Greedy ROI baseline) to maximize expected business value under total budget, maximum discount %, minimum purchase, and optional margin/uplift constraints.

---

## Key Features

- **Per-User Isolated Workspaces & Authentication**: Salted `PBKDF2-HMAC-SHA256` password hashing (200,000 iterations), HMAC-SHA256 Bearer tokens, signup/login/demo access, and isolated per-user upload directories.
- **Universal Dataset Ingestion & Column Mapping**: Supports `.csv`, single/multi-sheet `.xlsx`/`.xls`, and `.zip` archives with auto-suggested canonical mapping, manual overrides, `OrderAmount = Quantity × Price` derivation, and reusable mapping presets.
- **Rule-Based Data Cleaning Engine**: Audits anomalies before applying fixes, computes Data Quality Scores, separates returns/cancellations from positive sales, and logs cleaning runs in SQLite.
- **Interactive Analytics Dashboards**: 15 dedicated pages built with React, TypeScript, Tailwind CSS, Framer Motion, and Recharts.
- **Multi-Format Report Exports**: Downloadable **CSV**, **Excel (`.xlsx`)**, and **PDF** reports across analytical modules.

---

## System Architecture

```mermaid
flowchart LR
    U["React + TypeScript UI\n(Vite + Tailwind + Recharts)"] -->|"/api/* (Bearer JWT)"| API["FastAPI REST API\n(backend/main.py & routes.py)"]
    API --> AUTH["PBKDF2 + HMAC Auth\n(core/security.py)"]
    API --> WS["WorkspaceManager\n(services/workspace_service.py)"]
    WS --> DB[("SQLite\ncommerceiq.db")]
    WS --> ING["Ingestion & Cleaning\n(ml/ingestion.py, cleaning.py)"]
    ING --> CLV["CLV Engine\n(ml/clv_engine.py)"]
    CLV --> SEG["Segmentation\n(analytics/segmentation.py)"]
    CLV --> STAT["Log-Normal Tests\n(analytics/statistics.py)"]
    ING --> DUP["4-Level Entity Resolution\n(analytics/duplicate_detection.py)"]
    ING --> PCA["TF-IDF + KMeans + PCA\n(analytics/pca_patterns.py)"]
    CLV --> OPT["MILP Discount Optimizer\n(analytics/offers_optimizer.py)"]
    WS --> EXP["CSV / XLSX / PDF Exporter\n(services/report_exporter.py)"]
```

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Recharts, Framer Motion, Lucide Icons, Three.js |
| **Backend** | Python, FastAPI, Uvicorn, Pydantic v2 |
| **ML & Data Science** | Scikit-Learn, SciPy (`scipy.optimize.milp`, `scipy.stats`), Pandas, NumPy, Joblib, RapidFuzz |
| **Persistence & Export** | SQLite (`commerceiq.db`), OpenPyXL, FPDF2, Matplotlib, Seaborn |

---

## Project Folder Structure

```text
CommerceIQ/
├── frontend/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── assets/logo.svg
│   │   ├── components/         # Hero3DScene.tsx, Ecommerce3DShowcase.tsx, Logo.tsx, UI.tsx
│   │   ├── hooks/              # useAuth.ts
│   │   ├── layouts/            # AppLayout.tsx
│   │   ├── pages/              # Landing, Auth, Overview, Datasets, Cleaning, CLV, Models,
│   │   │                       # Segmentation, Statistics, Duplicates, PCA, Offers, Discounts, Reports, Settings
│   │   ├── services/           # api.ts
│   │   ├── styles/             # index.css
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.js
├── backend/
│   ├── app/
│   │   ├── api/routes.py
│   │   ├── core/               # config.py, security.py
│   │   ├── ml/                 # ingestion.py, cleaning.py, clv_engine.py
│   │   ├── analytics/          # segmentation.py, statistics.py, duplicate_detection.py,
│   │   │                       # pca_patterns.py, offers_optimizer.py
│   │   ├── schemas/requests.py
│   │   ├── services/           # workspace_service.py, report_exporter.py
│   │   └── utils/database.py
│   ├── main.py
│   ├── requirements.txt
│   ├── test_discount_edge_cases.py
│   └── test_e2e.py
├── data/
│   ├── bundled/                # Preloaded e-commerce benchmark CSVs
│   ├── uploads/                # Isolated per-user uploads (gitignored)
│   └── processed/              # Processed outputs (gitignored)
├── models/                     # Saved Joblib CLV model bundles (gitignored)
├── reports/                    # Generated report exports (gitignored)
├── docs/                       # Additional project documentation
├── .env.example
├── .gitignore
├── CONTRIBUTING.md
├── LICENSE
├── README.md
├── run_commerceiq.bat
└── run_commerceiq.ps1
```

---

## Installation & Startup Instructions

### Prerequisites

- **Python 3.10+**
- **Node.js 18+** and **npm**

### Environment Configuration

Copy `.env.example` to `.env` if you want to customize defaults:

```powershell
Copy-Item .env.example .env
```

### Windows PowerShell — One-Command Full-Stack Launch

```powershell
cd C:\Users\DELL\.gemini\antigravity\scratch\CommerceIQ
.\run_commerceiq.ps1
```

Or double-click `run_commerceiq.bat` in Windows Explorer.

### Manual Startup (Two Terminals)

**Terminal 1 — Backend (`http://127.0.0.1:8000`):**
```powershell
cd backend
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```
*(If `python` resolves to the Windows Store alias on your machine, use your Python path such as `C:\Users\DELL\AppData\Local\Python\bin\python.exe`.)*

**Terminal 2 — Frontend (`http://localhost:5173`):**
```powershell
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser (Swagger API docs are at **http://127.0.0.1:8000/docs**).

---

## API Documentation

All workspace routes require an `Authorization: Bearer <token>` header.

| Category | Method & Path | Description |
|---|---|---|
| **Health** | `GET /health` | Service health check |
| **Auth** | `POST /auth/signup`, `POST /auth/login`, `POST /auth/demo`, `GET /auth/me` | User registration, login, demo session, profile |
| **Datasets** | `GET /datasets`, `POST /datasets/select`, `POST /datasets/upload`, `GET /datasets/profile`, `POST /datasets/mapping`, `POST /datasets/configs` | List, switch, upload, profile, map columns, save presets |
| **Cleaning** | `GET /cleaning/status`, `POST /cleaning/apply` | Audit data issues and apply cleaning pipeline |
| **Overview & CLV** | `GET /overview`, `POST /clv/train`, `GET /clv/models`, `GET /clv/customers`, `POST /clv/predict` | KPIs, train 90/180/270d models, score customers |
| **Segmentation** | `GET /segmentation` | RFM + Predicted CLV customer segments |
| **Statistics** | `GET /statistics` | Distribution moments, percentiles, log-normality tests |
| **Duplicates** | `GET /duplicates`, `POST /duplicates/review` | 4-level duplicate audit & manual match review |
| **Patterns** | `GET /patterns/pca` | TF-IDF + MiniBatchKMeans + PCA purchasing patterns |
| **Offers & Discounts** | `GET /offers`, `POST /discounts/optimize` | Personalized offers & MILP discount optimization |
| **Reports** | `GET /reports/download?report_type=...&format=csv\|xlsx\|pdf` | Export analytical tables and summaries |

---

## Dataset Upload & Supported Formats

- **Formats**: `.csv`, `.xlsx`, `.xls` (single or multi-sheet), and `.zip` archives (up to `COMMERCEIQ_MAX_UPLOAD_MB`, default 100 MB).
- **Required Columns** (auto-mapped or manually selected in **Dataset Management**):
  - `Customer ID`
  - `InvoiceDate` (transaction timestamp)
  - `OrderAmount` (or `Quantity` + `Price`, from which `OrderAmount = Quantity × Price` is derived)
- **Optional Enrichments**: `Invoice`, `StockCode`, `Description`, `ProductCategory`, `Country`, `Email`, `Phone`, `CustomerName`, `Address`.

---

## Machine Learning & Analytical Methodologies

### 1. CLV Prediction & Evaluation Metrics
- **Temporal Feature Engineering**: Computes Recency, Frequency, Monetary, AOV, purchase interval, tenure, active months, product diversity, and returns ratio strictly before the temporal cutoff date to avoid target leakage.
- **Models Benchmarked**: Median Baseline, Mean Baseline, Linear Regression, Ridge Regression, Random Forest Regressor, HistGradientBoosting Regressor, and Gradient Boosting Regressor.
- **Metrics**: `MAE`, `RMSE`, `R²`, improvement over baseline, rolling cutoff validation, and original vs. `log1p` target comparison.

### 2. Log-Normal Statistical Testing
- Computes mean, median, mode, variance, standard deviation, quartiles, percentiles (P5–P99), skewness, and kurtosis.
- Runs **Shapiro-Wilk** / **D'Agostino-Pearson** and **Kolmogorov-Smirnov** tests on $\log(1 + \text{CLV})$ along with Q-Q plot coordinates.

### 3. Entity Resolution Methodology
- **Level 1**: Exact duplicate row detection.
- **Level 2**: Suspicious repeated invoice-product lines.
- **Level 3**: PII-aware fuzzy customer matching (RapidFuzz + TF-IDF) when `Email`, `Phone`, `CustomerName`, or `Address` are present, with Approve/Reject review persistence.
- **Level 4**: Explicit limitation disclosure when datasets lack PII (e.g., UCI Online Retail II).

### 4. PCA Purchasing Patterns
- Groups product descriptions via **TF-IDF + MiniBatchKMeans** (when explicit categories are absent), builds a Customer × Product Group spend matrix, and extracts principal components via **PCA**.

### 5. Discount Optimization Methodology
- Formulates discount allocation as a **Multiple-Choice Knapsack** problem solved with `scipy.optimize.milp` (HiGHS), benchmarked against a Greedy ROI-ratio baseline:

$$\max \sum_{i,k} \text{obj}_{i,k} \cdot x_{i,k} \quad \text{subject to} \quad \sum_{i,k} \text{cost}_{i,k} \cdot x_{i,k} \le \text{Budget}, \quad \sum_k x_{i,k} \le 1, \quad x_{i,k} \in \{0,1\}$$

- Enforces total budget, maximum discount %, minimum purchase threshold, anti-cannibalization exclusion for recently active Champions, optional per-customer caps, and optional profit margin / uplift assumptions.

---

## Testing Instructions

```powershell
# 1. Discount optimization edge-case tests
cd backend
python test_discount_edge_cases.py

# 2. Full end-to-end backend integration tests
python test_e2e.py

# 3. Frontend TypeScript check & production build
cd ..\frontend
npm run build
```

---

## Limitations

- **CLV Horizon Proxy**: Predicted CLV estimates future revenue over the selected 90/180/270-day window from historical transactions rather than guaranteed lifetime spend.
- **Anonymized Datasets**: Without PII columns (`Email`, `Phone`, `CustomerName`, `Address`), entity resolution cannot merge distinct `Customer ID`s as the same real-world person.
- **Simulated Uplift**: Discount optimization revenue and profit projections are scenario simulations using configured margin and elasticity/uplift assumptions, not proven causal A/B test effects.
- **MILP Candidate Cap**: For very large datasets, the MILP solver evaluates the top 600 eligible customers by predicted CLV to keep response times sub-second.

---

## Future Enhancements

- Uplift modeling from controlled A/B campaign experimentation logs.
- Async background job queue for multi-million-row dataset ingestion.
- Role-based team workspaces and scheduled automated report delivery.

---

## Author & Academic Project Information

- **Project**: CommerceIQ — Intelligent E-Commerce Analytics & Discount Optimization Platform
- **Repository**: [https://github.com/saisrujanreddymrbgp-afk/CommerceIQ](https://github.com/saisrujanreddymrbgp-afk/CommerceIQ)

---

## License

This project is licensed under the **MIT License** — see [LICENSE](LICENSE) for details.
