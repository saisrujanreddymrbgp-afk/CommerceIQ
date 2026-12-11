import React, { useEffect, useState } from 'react';
import { Download, Search, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { Card, KpiCard, LoadingState, NoticeBanner, SegmentBadge, fmtMoney, fmtNum } from '../components/UI';

export default function ClvPredictionPage({ refreshKey, onRetrained }: { refreshKey: number; onRetrained: () => void }) {
  const [horizon, setHorizon] = useState(90);
  const [search, setSearch] = useState('');
  const [customers, setCustomers] = useState<any[]>([]);
  const [disclaimer, setDisclaimer] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [training, setTraining] = useState(false);
  const [error, setError] = useState('');

  const loadCustomers = (q = search, resetSelected = false) => {
    setLoading(true);
    api
      .getClvCustomers(q, 'ALL', 100)
      .then((res) => {
        setCustomers(res.customers || []);
        setDisclaimer(res.disclaimer || '');
        if (res.horizon_days) setHorizon(res.horizon_days);
        if ((resetSelected || !selected) && res.customers?.length > 0) {
          handlePredict(res.customers[0].customer_id);
        } else if (res.customers?.length === 0) {
          setSelected(null);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCustomers(search, true);
  }, [refreshKey]);

  useEffect(() => {
    loadCustomers(search, false);
  }, [search]);

  const handleHorizonTrain = async (newH: number) => {
    setHorizon(newH);
    setTraining(true);
    setError('');
    try {
      await api.trainClv(newH);
      onRetrained();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setTraining(false);
    }
  };

  const handlePredict = async (cid: string) => {
    try {
      const res = await api.predictCustomerClv(cid);
      setSelected(res);
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <>
      {disclaimer && (
        <NoticeBanner type="info" title="CLV Proxy Definition">
          {disclaimer}
        </NoticeBanner>
      )}
      {selected?.poor_performance_warning && (
        <NoticeBanner type="warn" title="Model Accuracy Limitation">
          {selected.poor_performance_warning}
        </NoticeBanner>
      )}
      {error && <NoticeBanner type="error" title="CLV Error">{error}</NoticeBanner>}

      <Card
        title="CLV Prediction Controls & Horizon Selection"
        subtitle="Select a 90-, 180-, or 270-day future revenue window and inspect individual customer predictions"
        action={
          <button
            onClick={() => api.downloadReport('clv_predictions', 'csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50"
          >
            <Download size={14} /> Export CLV CSV
          </button>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          {[90, 180, 270].map((h) => (
            <button
              key={h}
              disabled={training}
              onClick={() => handleHorizonTrain(h)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                horizon === h
                  ? 'bg-indigo-600 text-white shadow'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {h}-Day Horizon
            </button>
          ))}
          <div className="relative flex-1 min-w-[220px]">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Customer ID or Country..."
              className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>
          {training && <span className="text-xs font-semibold text-indigo-600">Retraining models...</span>}
        </div>
      </Card>

      {selected && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card title={`Customer Prediction — ${selected.customer_id}`} subtitle={`Model: ${selected.model_used}`}>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <KpiCard label={`Predicted CLV (${selected.horizon_days}d)`} value={fmtMoney(selected.predicted_clv)} icon={Sparkles} accent="indigo" />
              <KpiCard label="Historical Spend" value={fmtMoney(selected.historical_spend)} accent="emerald" />
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between"><span>Segment</span><SegmentBadge segment={selected.segment} /></div>
              <div className="flex justify-between"><span>Recency</span><span className="font-semibold">{selected.features.recency_days} days</span></div>
              <div className="flex justify-between"><span>Frequency</span><span className="font-semibold">{selected.features.frequency} orders</span></div>
              <div className="flex justify-between"><span>Avg Order Value</span><span className="font-semibold">{fmtMoney(selected.features.avg_order_value)}</span></div>
              <div className="flex justify-between"><span>Avg Quantity / Order</span><span className="font-semibold">{selected.features.avg_purchase_quantity}</span></div>
              <div className="flex justify-between"><span>Purchase Interval</span><span className="font-semibold">{selected.features.purchase_interval_days} days</span></div>
            </div>
          </Card>

          <Card title="Recent Purchase History" subtitle="Latest positive transactions for selected customer" className="lg:col-span-2">
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                    <th className="p-2 text-left">Invoice</th>
                    <th className="p-2 text-left">Date</th>
                    <th className="p-2 text-left">Description</th>
                    <th className="p-2 text-right">Qty</th>
                    <th className="p-2 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {(selected.purchase_history || []).map((t: any, i: number) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="p-2 font-semibold">{t.invoice}</td>
                      <td className="p-2">{t.date}</td>
                      <td className="p-2 truncate max-w-[240px]">{t.description}</td>
                      <td className="p-2 text-right">{t.quantity}</td>
                      <td className="p-2 text-right font-bold">{fmtMoney(t.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {loading && customers.length === 0 ? (
        <LoadingState message="Loading customer CLV predictions..." />
      ) : (
        <Card title="Customer-Level CLV Prediction Table" subtitle="Click any customer row to inspect features and purchase history">
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                  <th className="p-2.5 text-left">Customer ID</th>
                  <th className="p-2.5 text-left">Segment</th>
                  <th className="p-2.5 text-right">Recency (d)</th>
                  <th className="p-2.5 text-right">Freq</th>
                  <th className="p-2.5 text-right">AOV</th>
                  <th className="p-2.5 text-right">Historical Spend</th>
                  <th className="p-2.5 text-right">Predicted CLV ({horizon}d)</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr
                    key={c.customer_id}
                    onClick={() => handlePredict(c.customer_id)}
                    className="border-t border-slate-100 hover:bg-indigo-50/50 cursor-pointer"
                  >
                    <td className="p-2.5 font-bold text-indigo-700">{c.customer_id}</td>
                    <td className="p-2.5"><SegmentBadge segment={c.segment} /></td>
                    <td className="p-2.5 text-right">{c.recency_days}</td>
                    <td className="p-2.5 text-right">{fmtNum(c.frequency)}</td>
                    <td className="p-2.5 text-right">{fmtMoney(c.avg_order_value)}</td>
                    <td className="p-2.5 text-right">{fmtMoney(c.historical_spend)}</td>
                    <td className="p-2.5 text-right font-extrabold text-slate-900">{fmtMoney(c.predicted_clv)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
