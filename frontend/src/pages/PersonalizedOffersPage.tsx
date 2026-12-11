import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, Search } from 'lucide-react';
import { api } from '../services/api';
import { Card, EmptyState, LoadingState, NoticeBanner, SegmentBadge, fmtMoney, fmtNum } from '../components/UI';

export default function PersonalizedOffersPage({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .getOffers()
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading) return <LoadingState message="Generating explainable personalized offers..." />;
  if (error) return <NoticeBanner type="error" title="Offers Error">{error}</NoticeBanner>;
  if (!data || !data.offers || data.offers.length === 0) {
    return <EmptyState title="No Personalized Offers Generated" description="Upload and train a valid CLV dataset to generate explainable customer offers." />;
  }

  const offers = (data.offers || []).filter((o: any) =>
    !search ? true : o.customer_id.toLowerCase().includes(search.toLowerCase()) || o.recommended_offer.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <NoticeBanner type="info" title="Explainability & Causal Transparency">
        {data.governance_note}
      </NoticeBanner>

      <Card title="Offer Strategy Distribution" subtitle={`Evaluated ${fmtNum(data.total_customers)} customers`}>
        <div className="h-60">
          <ResponsiveContainer>
            <BarChart data={data.offer_distribution || []} layout="vertical" margin={{ left: 45 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" />
              <YAxis type="category" dataKey="offer_type" width={200} tick={{ fontSize: 10.5 }} />
              <Tooltip />
              <Bar dataKey="count" name="Customers" fill="#4f46e5" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card
        title="Explainable Customer Offer Recommendations"
        action={
          <div className="flex gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter ID or offer..."
                className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <button
              onClick={() => api.downloadReport('personalized_offers', 'csv')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50"
            >
              <Download size={13} /> Export CSV
            </button>
          </div>
        }
      >
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                <th className="p-2 text-left">Customer ID</th>
                <th className="p-2 text-left">Segment</th>
                <th className="p-2 text-right">Predicted CLV</th>
                <th className="p-2 text-left">Recommended Offer</th>
                <th className="p-2 text-right">Suggested Discount</th>
                <th className="p-2 text-left">Reason for Recommendation</th>
              </tr>
            </thead>
            <tbody>
              {offers.map((o: any) => (
                <tr key={o.customer_id} className="border-t border-slate-100">
                  <td className="p-2 font-bold">{o.customer_id}</td>
                  <td className="p-2"><SegmentBadge segment={o.segment} /></td>
                  <td className="p-2 text-right font-semibold">{fmtMoney(o.predicted_clv)}</td>
                  <td className="p-2 font-semibold text-indigo-700">{o.recommended_offer}</td>
                  <td className="p-2 text-right font-bold">{o.suggested_discount_pct}%</td>
                  <td className="p-2 text-slate-600 min-w-[260px]">{o.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
