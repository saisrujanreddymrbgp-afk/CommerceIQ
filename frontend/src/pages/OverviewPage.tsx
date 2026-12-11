import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  DollarSign,
  Download,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { api } from '../services/api';
import {
  Card,
  EmptyState,
  KpiCard,
  LoadingState,
  NoticeBanner,
  SegmentBadge,
  fmtMoney,
  fmtNum,
} from '../components/UI';
import { PageId } from '../layouts/AppLayout';

const COLORS = ['#10b981', '#06b6d4', '#4f46e5', '#8b5cf6', '#f59e0b', '#64748b', '#ef4444'];

export default function OverviewPage({
  refreshKey,
  onNavigate,
}: {
  refreshKey: number;
  onNavigate: (p: PageId) => void;
}) {
  const [data, setData] = useState<any>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [segment, setSegment] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    api
      .getOverview({ dateFrom, dateTo, segment })
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [refreshKey, segment]);

  if (loading && !data) return <LoadingState message="Calculating overview metrics..." />;
  if (error) return <NoticeBanner type="error" title="Overview Error">{error}</NoticeBanner>;

  if (!data || !data.ready) {
    return (
      <EmptyState
        title="Dataset Mapping Required"
        description={
          data?.missing_required_fields?.length
            ? `Missing required columns: ${data.missing_required_fields.join('; ')}`
            : 'Upload or select a compatible transaction dataset in Dataset Management.'
        }
        action={
          <button
            onClick={() => onNavigate('datasets')}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
          >
            Go to Dataset Management
          </button>
        }
      />
    );
  }

  const { kpis, revenue_trend, segment_distribution, clv_distribution, top_customers, model_comparison, product_groups, discount_summary, meta } = data;

  return (
    <>
      {meta?.limitation_notice && (
        <NoticeBanner type="warn" title="Model / Horizon Notice">
          {meta.limitation_notice}
        </NoticeBanner>
      )}

      {/* Filter & Export Bar */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-slate-600">
              From:{' '}
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="ml-1 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              To:{' '}
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="ml-1 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
              />
            </label>
            <select
              value={segment}
              onChange={(e) => setSegment(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-medium"
            >
              <option value="ALL">All Segments</option>
              {(segment_distribution || []).map((s: any) => (
                <option key={s.segment} value={s.segment}>{s.segment}</option>
              ))}
            </select>
            <button
              onClick={load}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
            >
              Apply Filters
            </button>
          </div>
          <button
            onClick={() => api.downloadReport('clv_predictions', 'csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50"
          >
            <Download size={14} /> Export CLV CSV
          </button>
        </div>
      </Card>

      {/* 6 Overview KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard label="Total Customers" value={fmtNum(kpis.total_customers)} icon={Users} accent="indigo" />
        <KpiCard label="Total Transactions" value={fmtNum(kpis.total_transactions)} icon={ShoppingBag} accent="violet" />
        <KpiCard label="Total Revenue" value={fmtMoney(kpis.total_revenue)} icon={DollarSign} accent="emerald" />
        <KpiCard label="Avg Order Value" value={fmtMoney(kpis.average_order_value)} icon={TrendingUp} accent="cyan" />
        <KpiCard label="Avg Predicted CLV" value={fmtMoney(kpis.average_predicted_clv)} hint={`${meta?.effective_horizon_days || 90}d proxy`} icon={Sparkles} accent="indigo" />
        <KpiCard label="Duplicate Records" value={fmtNum(kpis.duplicate_records)} hint="Exact row duplicates" icon={AlertCircle} accent="rose" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card title="Revenue Trend" subtitle="Monthly net sales from cleaned positive transactions">
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={revenue_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: any) => fmtMoney(v)} />
                <Area type="monotone" dataKey="revenue" stroke="#4f46e5" fill="#c7d2fe" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Customer Segment Distribution" subtitle="Share of customers across RFM + CLV segments">
          <div className="h-64 flex items-center">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={segment_distribution} dataKey="count" nameKey="segment" innerRadius={50} outerRadius={85} paddingAngle={3}>
                  {(segment_distribution || []).map((_: any, i: number) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="CLV Distribution" subtitle="Histogram of predicted customer lifetime values">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={clv_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="bin" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Customers" fill="#06b6d4" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Model Comparison (RMSE)" subtitle={`Champion: ${data.best_model || 'N/A'}`}>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={model_comparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="model_name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="rmse" name="RMSE (lower is better)" fill="#7c3aed" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card title="Top Purchase Pattern Groups" subtitle="Revenue across derived or explicit product groups">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={product_groups} layout="vertical" margin={{ left: 25 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="group" width={125} tick={{ fontSize: 10.5 }} />
                <Tooltip formatter={(v: any) => fmtMoney(v)} />
                <Bar dataKey="revenue" fill="#10b981" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card
          title="Discount Allocation Snapshot & Top Customers"
          subtitle={`Budget Utilization: ${discount_summary?.budget_utilization_pct || 0}% (${fmtMoney(discount_summary?.estimated_campaign_cost)} / ${fmtMoney(discount_summary?.total_budget)})`}
        >
          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                  <th className="p-2 text-left">Customer</th>
                  <th className="p-2 text-left">Segment</th>
                  <th className="p-2 text-right">Hist. Spend</th>
                  <th className="p-2 text-right">Pred. CLV</th>
                </tr>
              </thead>
              <tbody>
                {(top_customers || []).map((c: any) => (
                  <tr key={c.customer_id} className="border-t border-slate-100">
                    <td className="p-2 font-bold">{c.customer_id}</td>
                    <td className="p-2"><SegmentBadge segment={c.segment} /></td>
                    <td className="p-2 text-right">{fmtMoney(c.historical_spend)}</td>
                    <td className="p-2 text-right font-bold text-indigo-600">{fmtMoney(c.predicted_clv)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
