import React, { useEffect, useState } from 'react';
import { CheckCircle2, Play, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import { Card, KpiCard, LoadingState, NoticeBanner, fmtMoney, fmtNum } from '../components/UI';

export default function DataCleaningPage({ refreshKey, onCleaned }: { refreshKey: number; onCleaned: () => void }) {
  const [data, setData] = useState<any>(null);
  const [opts, setOpts] = useState({
    remove_exact_duplicates: true,
    drop_missing_customer_id: true,
    drop_invalid_dates: true,
    separate_cancellations: true,
    remove_invalid_qty_price: true,
  });
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    api
      .getCleaningStatus()
      .then((res) => {
        setData(res);
        if (res.options) setOpts(res.options);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [refreshKey]);

  const handleApply = async () => {
    setRunning(true);
    setError('');
    setMsg('');
    try {
      const res = await api.applyCleaning(opts);
      setMsg(res.message);
      load();
      onCleaned();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  if (loading && !data) return <LoadingState message="Auditing data quality & anomalies..." />;
  if (error && !data) return <NoticeBanner type="error" title="Cleaning Error">{error}</NoticeBanner>;

  const preview = data?.preview || {};
  const issues = preview.issues || {};
  const report = data?.report || {};

  return (
    <>
      {error && <NoticeBanner type="error" title="Error">{error}</NoticeBanner>}
      {msg && <NoticeBanner type="success" title="Cleaning Completed">{msg}</NoticeBanner>}

      <NoticeBanner type="info" title="Transparent Data Quality Scoring">
        {preview.quality_rules_explanation} Returns and cancellations are separated from positive sales rather than silently discarded.
      </NoticeBanner>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Original Rows" value={fmtNum(report.original_rows ?? preview.original_rows)} accent="indigo" />
        <KpiCard label="Cleaned Positive Rows" value={fmtNum(report.cleaned_rows)} icon={CheckCircle2} accent="emerald" />
        <KpiCard label="Removed / Isolated" value={fmtNum(report.removed_rows)} hint={`${fmtNum(report.returns_and_cancellations_count)} returns/cancellations separated`} accent="amber" />
        <KpiCard label="Quality Score" value={`${report.quality_score_after ?? preview.quality_score}/100`} hint={`Pre-clean: ${preview.quality_score}/100`} icon={ShieldCheck} accent="cyan" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card
          title="Review Cleaning Operations Before Applying"
          subtitle="Toggle rules and inspect exact counts detected in raw dataset"
          action={
            <button
              disabled={running}
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              <Play size={13} /> {running ? 'Applying & Retraining...' : 'Apply Cleaning & Refresh ML'}
            </button>
          }
        >
          <div className="space-y-2.5">
            {(preview.recommended_actions || []).map((act: any) => (
              <label
                key={act.id}
                className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={(opts as any)[act.id]}
                    onChange={(e) => setOpts((p) => ({ ...p, [act.id]: e.target.checked }))}
                  />
                  {act.label}
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
                  {fmtNum(act.detected_count)} detected
                </span>
              </label>
            ))}
          </div>
        </Card>

        <Card title="Detected Data Quality Anomalies" subtitle="Pre-cleaning diagnostic breakdown">
          <table className="w-full text-xs">
            <tbody>
              <tr className="border-b border-slate-100"><td className="py-2 font-medium">Exact Duplicate Rows</td><td className="py-2 text-right font-bold">{fmtNum(issues.exact_duplicate_rows)}</td></tr>
              <tr className="border-b border-slate-100"><td className="py-2 font-medium">Repeated Transaction IDs</td><td className="py-2 text-right font-bold">{fmtNum(issues.duplicate_transaction_ids)}</td></tr>
              <tr className="border-b border-slate-100"><td className="py-2 font-medium">Missing Customer IDs</td><td className="py-2 text-right font-bold">{fmtNum(issues.missing_customer_ids)}</td></tr>
              <tr className="border-b border-slate-100"><td className="py-2 font-medium">Invalid Dates</td><td className="py-2 text-right font-bold">{fmtNum(issues.invalid_dates)}</td></tr>
              <tr className="border-b border-slate-100"><td className="py-2 font-medium">Zero / Negative Quantities</td><td className="py-2 text-right font-bold">{fmtNum(issues.non_positive_quantities)}</td></tr>
              <tr className="border-b border-slate-100"><td className="py-2 font-medium">Zero Prices / Negative Prices</td><td className="py-2 text-right font-bold">{fmtNum(issues.zero_prices)} / {fmtNum(issues.negative_prices)}</td></tr>
              <tr className="border-b border-slate-100"><td className="py-2 font-medium">Cancellations &amp; Returns</td><td className="py-2 text-right font-bold">{fmtNum(issues.cancellations_or_returns)}</td></tr>
              <tr><td className="py-2 font-medium">Cleaned Positive Sales Revenue</td><td className="py-2 text-right font-bold text-emerald-700">{fmtMoney(report.positive_sales_revenue)}</td></tr>
              {report.revenue_formula_match_pct !== null && report.revenue_formula_match_pct !== undefined && (
                <tr className="border-t border-slate-100"><td className="py-2 font-medium">Revenue = Qty &times; Price Verification</td><td className="py-2 text-right font-bold text-indigo-700">{report.revenue_formula_match_pct}% rows match</td></tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>

      <Card title="Recorded Cleaning Operations Log" subtitle="Audit trail persisted in SQLite">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
              <th className="p-2.5 text-left">Operation</th>
              <th className="p-2.5 text-right">Rows Removed / Isolated</th>
              <th className="p-2.5 text-left">Explanation</th>
            </tr>
          </thead>
          <tbody>
            {(report.operations_applied || []).map((op: any, i: number) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="p-2.5 font-bold">{op.step}</td>
                <td className="p-2.5 text-right font-semibold">{fmtNum(op.removed)}</td>
                <td className="p-2.5 text-slate-600">{op.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
