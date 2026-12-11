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
import { api } from '../services/api';
import { Card, LoadingState, NoticeBanner, SegmentBadge, fmtMoney, fmtNum } from '../components/UI';

const SEG_COLORS: Record<string, string> = {
  Champions: '#10b981',
  'High Value': '#06b6d4',
  'Loyal Customers': '#4f46e5',
  'Potential Loyalists': '#8b5cf6',
  'At Risk': '#f59e0b',
  'Low Value': '#64748b',
  Inactive: '#ef4444',
};

export default function SegmentationPage({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<any>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [segFilter, setSegFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    Promise.all([api.getSegmentation(), api.getClvCustomers('', segFilter, 120)])
      .then(([sRes, cRes]) => {
        setData(sRes);
        setCustomers(cRes.customers || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [refreshKey, segFilter]);

  if (loading && !data) return <LoadingState message="Segmenting customers across RFM & CLV..." />;
  if (error) return <NoticeBanner type="error" title="Segmentation Error">{error}</NoticeBanner>;

  const summary = data?.summary || [];
  const scatter = data?.scatter || [];

  return (
    <>
      {data?.rules_note && (
        <NoticeBanner type="info" title="Segmentation Governance">
          {data.rules_note}
        </NoticeBanner>
      )}

      <Card title="Segment Performance Breakdown" subtitle="Customer count, revenue contribution, average CLV, and RFM averages">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                <th className="p-2.5 text-left">Segment</th>
                <th className="p-2.5 text-right">Customers</th>
                <th className="p-2.5 text-right">Share</th>
                <th className="p-2.5 text-right">Revenue Contribution</th>
                <th className="p-2.5 text-right">Avg Predicted CLV</th>
                <th className="p-2.5 text-right">Avg Frequency</th>
                <th className="p-2.5 text-right">Avg Recency (d)</th>
              </tr>
            </thead>
            <tbody>
              {summary.map((s: any) => (
                <tr key={s.segment} className="border-t border-slate-100">
                  <td className="p-2.5"><SegmentBadge segment={s.segment} /></td>
                  <td className="p-2.5 text-right font-bold">{fmtNum(s.count)}</td>
                  <td className="p-2.5 text-right">{s.pct_customers}%</td>
                  <td className="p-2.5 text-right font-semibold">{fmtMoney(s.revenue_contribution)} ({s.revenue_share_pct}%)</td>
                  <td className="p-2.5 text-right font-bold text-indigo-600">{fmtMoney(s.avg_clv)}</td>
                  <td className="p-2.5 text-right">{s.avg_frequency}</td>
                  <td className="p-2.5 text-right">{s.avg_recency_days}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card title="Revenue Contribution & Avg CLV by Segment">
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={summary}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="segment" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: any) => fmtMoney(v)} />
                <Legend />
                <Bar dataKey="avg_clv" name="Avg Predicted CLV" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="avg_monetary" name="Avg Historical Spend" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Recency vs Predicted CLV Cluster Map">
          <div className="h-72">
            <ResponsiveContainer>
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" dataKey="recency_days" name="Recency (days)" />
                <YAxis type="number" dataKey="predicted_clv" name="Predicted CLV" />
                <Tooltip />
                <Legend />
                {summary.map((s: any) => (
                  <Scatter
                    key={s.segment}
                    name={s.segment}
                    data={scatter.filter((p: any) => p.segment === s.segment)}
                    fill={SEG_COLORS[s.segment] || '#64748b'}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card
        title="Customer-Level Segment Records"
        action={
          <select
            value={segFilter}
            onChange={(e) => setSegFilter(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
          >
            <option value="ALL">All Segments</option>
            {summary.map((s: any) => <option key={s.segment} value={s.segment}>{s.segment}</option>)}
          </select>
        }
      >
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                <th className="p-2 text-left">Customer ID</th>
                <th className="p-2 text-left">Segment</th>
                <th className="p-2 text-right">Recency</th>
                <th className="p-2 text-right">Frequency</th>
                <th className="p-2 text-right">Monetary</th>
                <th className="p-2 text-right">Predicted CLV</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.customer_id} className="border-t border-slate-100">
                  <td className="p-2 font-bold">{c.customer_id}</td>
                  <td className="p-2"><SegmentBadge segment={c.segment} /></td>
                  <td className="p-2 text-right">{c.recency_days} d</td>
                  <td className="p-2 text-right">{c.frequency}</td>
                  <td className="p-2 text-right">{fmtMoney(c.historical_spend)}</td>
                  <td className="p-2 text-right font-bold text-indigo-600">{fmtMoney(c.predicted_clv)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
