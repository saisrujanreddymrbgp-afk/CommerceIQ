import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Award, BrainCircuit } from 'lucide-react';
import { api } from '../services/api';
import { Card, KpiCard, LoadingState, NoticeBanner, fmtNum } from '../components/UI';

export default function ModelPerformancePage({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .getClvModels()
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading) return <LoadingState message="Loading model comparison & rolling validation metrics..." />;
  if (error) return <NoticeBanner type="error" title="Model Error">{error}</NoticeBanner>;
  if (!data) return null;

  const {
    best_model_name,
    metrics = [],
    target_transform_comparison = [],
    rolling_validation = [],
    feature_importance = [],
    actual_vs_predicted = [],
    meta = {},
  } = data;
  const best = metrics.find((m: any) => m.is_best) || metrics[0] || {};
  const isPoor = Boolean(meta.poor_performance_warning);

  return (
    <>
      {meta.limitation_notice && (
        <NoticeBanner type="warn" title="Dataset / Validation Limitation">
          {meta.limitation_notice}
        </NoticeBanner>
      )}
      {isPoor && (
        <NoticeBanner type="warn" title="Honest Model Performance Warning">
          {meta.poor_performance_warning}
        </NoticeBanner>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Selected Model"
          value={best_model_name}
          hint={`Validation: ${meta.validation_mode}`}
          icon={isPoor ? AlertTriangle : Award}
          accent={isPoor ? 'amber' : 'emerald'}
        />
        <KpiCard
          label="RMSE / MAE"
          value={`${best.rmse} / ${best.mae}`}
          hint={`Zero targets: ${meta.zero_future_pct ?? 0}% | Outliers (>3×IQR): ${fmtNum(meta.target_outliers_3iqr)}`}
          icon={BrainCircuit}
          accent="indigo"
        />
        <KpiCard
          label="Held-Out R² Score"
          value={best.r2}
          hint={`Horizon: ${meta.effective_horizon_days} days`}
          accent={best.r2 > 0.2 ? 'emerald' : 'amber'}
        />
        <KpiCard
          label="Train / Test Customers"
          value={`${fmtNum(meta.train_customers)} / ${fmtNum(meta.test_customers)}`}
          hint={`Total Modeled: ${fmtNum(meta.total_customers_modeled)}`}
          accent="cyan"
        />
      </div>

      <Card
        title="Model & Baseline Comparison"
        subtitle={`Observation Window: ${meta.observation_window} | Target: ${meta.target_definition}`}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                <th className="p-2.5 text-left">Model Name</th>
                <th className="p-2.5 text-right">MAE</th>
                <th className="p-2.5 text-right">RMSE</th>
                <th className="p-2.5 text-right">R²</th>
                <th className="p-2.5 text-right">MAE vs Median</th>
                <th className="p-2.5 text-right">RMSE vs Median</th>
                <th className="p-2.5 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {metrics.map((m: any) => (
                <tr key={m.model_name} className="border-t border-slate-100">
                  <td className="p-2.5 font-bold">{m.model_name}</td>
                  <td className="p-2.5 text-right">{m.mae}</td>
                  <td className="p-2.5 text-right font-bold">{m.rmse}</td>
                  <td className="p-2.5 text-right">{m.r2}</td>
                  <td className="p-2.5 text-right">
                    {m.model_name === 'Median Baseline' ? '0.0% (Ref)' : `${m.mae_improvement_pct > 0 ? '+' : ''}${m.mae_improvement_pct}%`}
                  </td>
                  <td className="p-2.5 text-right font-semibold">
                    {m.model_name === 'Median Baseline' ? '0.0% (Ref)' : `${m.rmse_improvement_pct > 0 ? '+' : ''}${m.rmse_improvement_pct}%`}
                  </td>
                  <td className="p-2.5">
                    {m.is_best ? (
                      <span className={`px-2.5 py-0.5 rounded-full font-bold ${isPoor ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                        {isPoor ? 'Best (Weak Signal)' : 'Validated Champion'}
                      </span>
                    ) : m.is_baseline ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">Baseline</span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold">Candidate</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card title="Target Distribution Strategy (Original vs Log1p)" subtitle="Evaluates whether log1p + expm1 inverse transform improves tail error">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                <th className="p-2 text-left">Target Mode</th>
                <th className="p-2 text-right">MAE</th>
                <th className="p-2 text-right">RMSE</th>
                <th className="p-2 text-right">R²</th>
              </tr>
            </thead>
            <tbody>
              {target_transform_comparison.map((t: any) => (
                <tr key={t.target_mode} className="border-t border-slate-100">
                  <td className="p-2 font-bold">{t.target_mode}</td>
                  <td className="p-2 text-right">{t.mae}</td>
                  <td className="p-2 text-right font-bold">{t.rmse}</td>
                  <td className="p-2 text-right">{t.r2}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Temporal Rolling Cutoff Validation" subtitle="Checks stability across primary and earlier historical cutoffs">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                <th className="p-2 text-left">Split / Cutoff</th>
                <th className="p-2 text-right">Customers</th>
                <th className="p-2 text-right">MAE</th>
                <th className="p-2 text-right">RMSE</th>
                <th className="p-2 text-right">R²</th>
              </tr>
            </thead>
            <tbody>
              {rolling_validation.map((rv: any, i: number) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="p-2 font-bold">{rv.split} ({rv.cutoff_date})</td>
                  <td className="p-2 text-right">{fmtNum(rv.customers)}</td>
                  <td className="p-2 text-right">{rv.mae}</td>
                  <td className="p-2 text-right font-bold">{rv.rmse}</td>
                  <td className="p-2 text-right">{rv.r2}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card title="Actual vs Predicted CLV (Held-Out Test Set)" subtitle={`Selected Model: ${best_model_name}`}>
          <div className="h-72">
            <ResponsiveContainer>
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" dataKey="actual" name="Actual CLV" />
                <YAxis type="number" dataKey="predicted" name="Predicted CLV" />
                <Tooltip />
                <Scatter name="Test Customers" data={actual_vs_predicted} fill="#4f46e5" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Feature Importance (%)" subtitle="Top historical predictors in selected model">
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={feature_importance.slice(0, 10)} layout="vertical" margin={{ left: 35 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" unit="%" />
                <YAxis type="category" dataKey="feature" width={150} tick={{ fontSize: 10.5 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="importance_pct" name="Importance (%)" fill="#7c3aed" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </>
  );
}
