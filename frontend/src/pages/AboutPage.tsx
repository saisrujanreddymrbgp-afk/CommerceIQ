import React from 'react';
import { BookOpen, BrainCircuit, GitMerge, Layers, Percent, Sigma } from 'lucide-react';
import { Card, NoticeBanner } from '../components/UI';

const OBJECTIVES = [
  {
    icon: BrainCircuit,
    title: 'Objective 1 — Customer Lifetime Value Prediction',
    why: 'Predicts future customer revenue over 90-, 180-, and 270-day horizons using strictly pre-cutoff RFM, cadence, returns ratio, and monthly spend features.',
    algorithms: 'Linear Regression, Ridge Regression, Random Forest Regressor, HistGradientBoosting Regressor, and Median/Mean Baselines.',
    evaluation: 'Evaluated on held-out customers with MAE, RMSE, R², and rolling multi-cutoff temporal validation.',
    limitation: 'Predicted CLV represents future-window revenue proxy—not guaranteed lifetime spend. Sparse samples may exhibit low R².',
  },
  {
    icon: Sigma,
    title: 'Objective 2 — Statistical Testing of CLV Distribution',
    why: 'Verifies whether positive customer value follows a log-normal distribution rather than relying on visual histogram inspection alone.',
    algorithms: 'Log-transformation ln(CLV), Shapiro-Wilk (N <= 5000) / D’Agostino-Pearson (N > 5000), Kolmogorov-Smirnov test, and Normal Q-Q quantiles.',
    evaluation: 'Formal H0/H1 hypothesis testing at alpha = 0.05 with test statistic, p-value, skewness, and kurtosis.',
    limitation: 'Zero and negative values are excluded prior to ln(CLV); large samples can reject strict normality for minor tail deviations.',
  },
  {
    icon: GitMerge,
    title: 'Objective 3 — Customer Entity Resolution',
    why: 'Identifies duplicate customer profiles across normalized emails, phone numbers, names, and addresses without unsafe auto-merging.',
    algorithms: 'Gmail/alias email normalization, phone digit normalization, RapidFuzz token_sort/token_set similarity, TF-IDF char n-gram cosine similarity, and graph connected components.',
    evaluation: 'Weighted confidence scores (High/Medium/Low) with matching field explanations and SQLite consolidation audit history.',
    limitation: 'Datasets without PII (such as UCI Online Retail II) are restricted to exact row and suspicious invoice-SKU checks.',
  },
  {
    icon: Layers,
    title: 'Objective 4 — PCA on Customer Purchase Categories',
    why: 'Reduces high-dimensional Customer × Product Category spending matrices into orthogonal principal components to uncover buyer archetypes.',
    algorithms: 'Explicit category mapping or TF-IDF + MiniBatchKMeans product-group inference, StandardScaler, and PCA.',
    evaluation: 'Explained variance ratio, cumulative variance scree plot, PC1/PC2 category loadings, and 2D cluster projection.',
    limitation: 'PCA captures linear variance in spending patterns and does not prove causal product affinity.',
  },
  {
    icon: Percent,
    title: 'Objective 5 — Constrained Discount Optimization',
    why: 'Allocates personalized discounts to maximize scenario incremental profit subject to fixed promotional budget and discount limits.',
    algorithms: 'Exact Mixed-Integer Linear Programming (SciPy HiGHS MILP) benchmarked against a Greedy ROI Heuristic Baseline.',
    evaluation: 'Budget utilization, expected incremental profit, scenario comparison, and constraint satisfaction checks.',
    limitation: 'Expected revenue and uplift rely on user-configured scenario assumptions—not proven causal effects from A/B trials.',
  },
];

export default function AboutPage() {
  return (
    <>
      <NoticeBanner type="info" title="Research Problem Statement">
        &ldquo;E-commerce Customer Lifetime Value: Amazon/Flipkart style data. Estimate CLV with regression, test if CLV is log-normal, entity resolution for same customer with multiple emails, PCA on purchase categories, optimize discount offers with constrained optimization.&rdquo;
      </NoticeBanner>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {OBJECTIVES.map((obj) => {
          const Icon = obj.icon;
          return (
            <Card key={obj.title} title={obj.title}>
              <div className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
                <div className="flex items-start gap-2.5">
                  <Icon size={17} className="text-indigo-600 shrink-0 mt-0.5" />
                  <p>{obj.why}</p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <strong>Algorithms:</strong> {obj.algorithms}
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <strong>Evaluation:</strong> {obj.evaluation}
                </div>
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                  <strong>Limitations:</strong> {obj.limitation}
                </div>
              </div>
            </Card>
          );
        })}

        <Card title="Academic Review & Reproducibility Summary">
          <div className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
            <div className="flex items-center gap-2 font-bold text-indigo-700">
              <BookOpen size={16} /> End-to-End Engineering Architecture
            </div>
            <p>
              CommerceIQ pairs a TypeScript + Tailwind + Recharts + Three.js frontend with a FastAPI + Scikit-Learn + SciPy + RapidFuzz + SQLite backend.
            </p>
            <p>
              All calculations run dynamically on uploaded CSV or multi-sheet Excel datasets, with zero hardcoded predictions or fabricated metrics.
            </p>
          </div>
        </Card>
      </div>
    </>
  );
}
