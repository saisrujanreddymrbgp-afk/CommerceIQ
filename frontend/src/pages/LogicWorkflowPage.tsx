import React, { useState } from 'react';
import { ArrowDown, ArrowUpDown } from 'lucide-react';
import { Card } from '../components/UI';

const STAGES = [
  { name: 'Dataset Upload', input: 'CSV, XLSX, multi-sheet Excel, or ZIP file', processing: 'File type/size validation & encoding detection', algorithm: 'OpenPyXL / Pandas parser', output: 'Raw DataFrame isolated to user', purpose: 'Ingest any e-commerce transaction schema safely' },
  { name: 'Column Detection and Mapping', input: 'Raw column names & data types', processing: 'Alias dictionary + heuristic type matching', algorithm: 'Regex key normalization + datetime/numeric sniffing', output: 'Validated canonical column map', purpose: 'Make CommerceIQ dataset-agnostic' },
  { name: 'Data Validation', input: 'Mapped raw columns', processing: 'Check core CLV fields & calculate Revenue = Qty × Price if needed', algorithm: 'Schema constraint checks', output: 'Validation diagnostics & missing field report', purpose: 'Prevent silent failures on incomplete data' },
  { name: 'Data Cleaning', input: 'Validated raw transactions', processing: 'Audit missing values, exact dups, negative prices, returns/cancellations', algorithm: 'Rule-based separation & quality scoring', output: 'Positive sales DataFrame + isolated returns table', purpose: 'Protect downstream ML from corrupted records' },
  { name: 'Feature Engineering', input: 'Cleaned positive transactions + returns', processing: 'Compute Recency, Frequency, Monetary, AOV, Avg Qty, Interval, Tenure', algorithm: 'Temporal cutoff splitting (no future leakage)', output: 'Observation features + future-window target', purpose: 'Build leak-free predictive customer profiles' },
  { name: 'CLV Model Training', input: 'Observation features & future horizon target (90/180/270d)', processing: 'Customer-level 80/20 train/test split', algorithm: 'Median Baseline, Random Forest, HistGradientBoosting', output: 'Serialized Joblib model bundle', purpose: 'Predict estimated future-window customer value' },
  { name: 'Model Evaluation', input: 'Test predictions & ground-truth future spend', processing: 'Error & variance benchmarking', algorithm: 'MAE, RMSE, R² comparison', output: 'Champion model selection & scatter diagnostics', purpose: 'Select best empirical regressor transparently' },
  { name: 'Customer Segmentation', input: 'RFM scores + Predicted CLV', processing: 'Quintile ranking & segment assignment', algorithm: 'Empirical RFM + CLV tier rules', output: 'Champions, High Value, Loyal, Potential, At Risk, Low, Inactive', purpose: 'Group buyers into actionable marketing cohorts' },
  { name: 'Statistical Analysis', input: 'CLV, Revenue, Frequency, AOV series', processing: 'Descriptive moments & log transformation', algorithm: 'Shapiro-Wilk / D’Agostino-Pearson + KS log-normality tests', output: 'Moments, percentiles, p-values & Q-Q quantiles', purpose: 'Rigorous econometric validation of spend tails' },
  { name: 'Duplicate Detection', input: 'Raw transactions + optional PII fields', processing: '4-level exact, invoice-SKU, and fuzzy profile checks', algorithm: 'Row hashing + SequenceMatcher fuzzy similarity', output: 'Reviewable duplicate audit report', purpose: 'Surface duplicates without false auto-merges' },
  { name: 'PCA Purchase Analysis', input: 'Customer × Product descriptions / categories', processing: 'Text cleaning + customer-group spend matrix', algorithm: 'TF-IDF + MiniBatchKMeans + StandardScaler + PCA', output: '2D customer clusters & explained variance', purpose: 'Discover latent product purchasing archetypes' },
  { name: 'Offer Recommendation', input: 'RFM, segment, predicted CLV & product affinity', processing: 'Rule-based explainable offer mapping', algorithm: 'Segment-specific incentive policies', output: 'Offer type, suggested discount & rationale', purpose: 'Provide human-readable retention actions' },
  { name: 'Discount Optimization', input: 'Budget, margin, discount rate, uplift & segment filters', processing: 'ROI ranking under budget & per-customer caps', algorithm: 'Greedy knapsack scenario optimizer', output: 'Selected customers, cost, utilization & scenario comparison', purpose: 'Maximize scenario profit within fixed budget' },
  { name: 'Final Business Intelligence Dashboard', input: 'All persisted pipeline outputs', processing: 'Interactive filtering & multi-format serialization', algorithm: 'React + Recharts + CSV / XLSX / PDF exporters', output: 'Executive UI & downloadable reports', purpose: 'Turn analytics into confident business decisions' },
];

const ARCH_LAYERS = [
  { name: 'React Frontend', desc: 'TypeScript + Tailwind + Framer Motion + Recharts (Landing, Auth, 14 Interactive Pages)' },
  { name: 'FastAPI Backend', desc: 'REST API + Pydantic Validation + PBKDF2-HMAC-SHA256 Auth + Per-User Isolation' },
  { name: 'Data Processing Layer', desc: 'Universal CSV/XLSX/ZIP Ingestion, Auto Column Mapper, Transparent Data Cleaning' },
  { name: 'Machine Learning Layer', desc: 'Leak-Free Temporal Split, Median Baseline, Random Forest, HistGradientBoosting, Joblib' },
  { name: 'Analytics and Optimization Layer', desc: 'RFM Segmentation, SciPy Log-Normal Tests, 4-Level Duplicates, TF-IDF + PCA, Knapsack Optimizer' },
  { name: 'Results and Reports', desc: 'SQLite Audit Logs + CSV, Excel (.xlsx), and PDF Downloadable Reports' },
];

export default function LogicWorkflowPage() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const stage = STAGES[selectedIdx];

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card title="Interactive 14-Stage Processing Pipeline" subtitle="Click any stage to inspect its Input, Processing, Algorithm, Output, and Purpose" className="lg:col-span-5">
          <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-1">
            {STAGES.map((s, i) => (
              <React.Fragment key={s.name}>
                <button
                  onClick={() => setSelectedIdx(i)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2.5 border transition-all ${
                    selectedIdx === i
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-indigo-50'
                  }`}
                >
                  <span className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                    selectedIdx === i ? 'bg-white text-indigo-700' : 'bg-indigo-100 text-indigo-700'
                  }`}>
                    {i + 1}
                  </span>
                  {s.name}
                </button>
                {i < STAGES.length - 1 && (
                  <div className="flex justify-center text-slate-400">
                    <ArrowDown size={12} />
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        </Card>

        <div className="lg:col-span-7 space-y-5">
          <Card title={`Stage ${selectedIdx + 1}: ${stage.name}`} subtitle="Detailed Technical Specification">
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200"><strong className="text-indigo-700">Input:</strong> {stage.input}</div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200"><strong className="text-indigo-700">Processing:</strong> {stage.processing}</div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200"><strong className="text-indigo-700">Algorithm / Method:</strong> {stage.algorithm}</div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200"><strong className="text-indigo-700">Output:</strong> {stage.output}</div>
              <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200"><strong className="text-indigo-900">Purpose:</strong> {stage.purpose}</div>
            </div>
          </Card>

          <Card title="6-Layer System Architecture Diagram" subtitle="Modular end-to-end execution stack">
            <div className="space-y-2">
              {ARCH_LAYERS.map((layer, idx) => (
                <React.Fragment key={layer.name}>
                  <div className="p-3.5 rounded-xl bg-[#0a0f24] text-white border border-indigo-500/30">
                    <div className="text-xs font-extrabold text-cyan-300">{layer.name}</div>
                    <div className="text-[11.5px] text-slate-300 mt-0.5">{layer.desc}</div>
                  </div>
                  {idx < ARCH_LAYERS.length - 1 && (
                    <div className="flex justify-center text-indigo-500">
                      <ArrowUpDown size={14} />
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
