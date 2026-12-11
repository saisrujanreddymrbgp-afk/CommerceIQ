import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { Card, EmptyState, LoadingState, NoticeBanner, fmtNum } from '../components/UI';

export default function StatisticalAnalysisPage({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .getStatistics()
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading) return <LoadingState message="Computing descriptive statistics & log-normality tests..." />;
  if (error) return <NoticeBanner type="error" title="Statistics Error">{error}</NoticeBanner>;
  if (!data || !data.distributions || data.distributions.length === 0) {
    return <EmptyState title="No Statistical Data Available" description="Upload and validate a complete CLV dataset to compute descriptive moments and log-normality tests." />;
  }

  const { distributions = [], log_normal_test = {}, clv_histogram = [], log_clv_histogram = [], qq_plot = [] } = data;

  return (
    <>
      <Card title="Descriptive Moments & Tail Metrics" subtitle="Mean, Median, Mode, Std Dev, Variance, Min, Max, Quartiles, Skewness & Kurtosis">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                <th className="p-2 text-left">Metric</th>
                <th className="p-2 text-right">N</th>
                <th className="p-2 text-right">Mean</th>
                <th className="p-2 text-right">Median</th>
                <th className="p-2 text-right">Mode</th>
                <th className="p-2 text-right">Std Dev</th>
                <th className="p-2 text-right">Variance</th>
                <th className="p-2 text-right">Min / Max</th>
                <th className="p-2 text-right">Q1 / Q3</th>
                <th className="p-2 text-right">Skewness</th>
                <th className="p-2 text-right">Kurtosis</th>
              </tr>
            </thead>
            <tbody>
              {distributions.map((d: any) => (
                <tr key={d.metric} className="border-t border-slate-100">
                  <td className="p-2 font-bold">{d.metric}</td>
                  <td className="p-2 text-right">{fmtNum(d.count)}</td>
                  <td className="p-2 text-right">{fmtNum(d.mean, 2)}</td>
                  <td className="p-2 text-right">{fmtNum(d.median, 2)}</td>
                  <td className="p-2 text-right">{fmtNum(d.mode, 2)}</td>
                  <td className="p-2 text-right">{fmtNum(d.std_dev, 2)}</td>
                  <td className="p-2 text-right">{fmtNum(d.variance, 1)}</td>
                  <td className="p-2 text-right">{fmtNum(d.min, 2)} / {fmtNum(d.max, 2)}</td>
                  <td className="p-2 text-right">{fmtNum(d.q1, 2)} / {fmtNum(d.q3, 2)}</td>
                  <td className="p-2 text-right font-semibold">{d.skewness}</td>
                  <td className="p-2 text-right font-semibold">{d.kurtosis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Percentile Breakdown (P5 to P99)" subtitle="Quantifying heavy-tailed spend concentration">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                <th className="p-2 text-left">Metric</th>
                {['p5', 'p10', 'p25', 'p50', 'p75', 'p90', 'p95', 'p99'].map((p) => (
                  <th key={p} className="p-2 text-right uppercase">{p}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {distributions.map((d: any) => (
                <tr key={d.metric} className="border-t border-slate-100">
                  <td className="p-2 font-bold">{d.metric}</td>
                  {['p5', 'p10', 'p25', 'p50', 'p75', 'p90', 'p95', 'p99'].map((p) => (
                    <td key={p} className="p-2 text-right">{fmtNum(d.percentiles?.[p], 2)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Formal Log-Normality Hypothesis Test" subtitle={log_normal_test.test_name}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div><span className="font-bold text-slate-700">Null Hypothesis (H0):</span> {log_normal_test.null_hypothesis}</div>
            <div><span className="font-bold text-slate-700">Alternative Hypothesis (H1):</span> {log_normal_test.alternative_hypothesis}</div>
            <div><span className="font-bold text-slate-700">Target Analyzed:</span> {log_normal_test.target_analyzed} (N = {fmtNum(log_normal_test.sample_size)})</div>
            <div>
              <span className="font-bold text-slate-700">Test Statistic:</span> {log_normal_test.test_statistic ?? 'N/A'} |{' '}
              <span className="font-bold text-slate-700">P-Value:</span>{' '}
              {log_normal_test.p_value !== null && log_normal_test.p_value !== undefined
                ? Number(log_normal_test.p_value).toExponential(4)
                : 'N/A'}
            </div>
            {log_normal_test.ks_statistic !== undefined && (
              <div>
                <span className="font-bold text-slate-700">KS Goodness-of-Fit:</span> D = {log_normal_test.ks_statistic} (p = {Number(log_normal_test.ks_p_value).toExponential(3)})
              </div>
            )}
          </div>
          <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/60 flex flex-col justify-center">
            <div className="font-bold text-indigo-950 mb-1">
              Statistical Decision (&alpha; = {log_normal_test.alpha}):{' '}
              {log_normal_test.is_lognormal ? 'Consistent with Log-Normal' : 'Rejects Strict Log-Normality'}
            </div>
            <p className="text-indigo-900 leading-relaxed">{log_normal_test.interpretation}</p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card title="Raw CLV Histogram" subtitle="Right-skewed empirical distribution">
          <div className="h-60">
            <ResponsiveContainer>
              <BarChart data={clv_histogram}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="midpoint" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#4f46e5" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Log-Transformed ln(CLV) Histogram" subtitle="Assessing symmetry after log transform">
          <div className="h-60">
            <ResponsiveContainer>
              <BarChart data={log_clv_histogram}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="midpoint" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#06b6d4" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Normal Q-Q Plot on ln(CLV)" subtitle="Theoretical normal quantiles vs empirical ln(CLV)">
          <div className="h-60">
            <ResponsiveContainer>
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" dataKey="theoretical" name="Theoretical Z" />
                <YAxis type="number" dataKey="sample" name="Sample ln(CLV)" />
                <Tooltip />
                <Scatter data={qq_plot} fill="#7c3aed" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </>
  );
}
