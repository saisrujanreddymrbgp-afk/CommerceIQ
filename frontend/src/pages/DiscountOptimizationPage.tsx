import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileSpreadsheet, Play } from 'lucide-react';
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

const ALL_SEGMENTS = [
  'ALL',
  'Champions',
  'High Value',
  'Loyal Customers',
  'Potential Loyalists',
  'At Risk',
  'Low Value',
  'Inactive',
];

export default function DiscountOptimizationPage({ refreshKey }: { refreshKey: number }) {
  const [totalBudget, setTotalBudget] = useState('5000');
  const [maxDiscountPct, setMaxDiscountPct] = useState('25');
  const [minPurchaseAmount, setMinPurchaseAmount] = useState('0');
  const [discountOptionsText, setDiscountOptionsText] = useState('5, 10, 15, 20');
  const [assumedMarginPct, setAssumedMarginPct] = useState('35');
  const [assumedUpliftPct, setAssumedUpliftPct] = useState('');
  const [maxDiscountPerCust, setMaxDiscountPerCust] = useState('');
  const [targetSegment, setTargetSegment] = useState('ALL');
  const [targetCustomerIdsText, setTargetCustomerIdsText] = useState('');

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [validationErr, setValidationErr] = useState('');
  const [apiErr, setApiErr] = useState('');

  const buildAndRun = () => {
    setValidationErr('');
    setApiErr('');

    const budget = Number(totalBudget);
    const maxPct = Number(maxDiscountPct);
    const minPurch = minPurchaseAmount.trim() === '' ? 0 : Number(minPurchaseAmount);
    const margin = assumedMarginPct.trim() === '' ? null : Number(assumedMarginPct);
    const uplift = assumedUpliftPct.trim() === '' ? null : Number(assumedUpliftPct);
    const maxPerCust = maxDiscountPerCust.trim() === '' ? null : Number(maxDiscountPerCust);

    if (!Number.isFinite(budget) || budget < 0) {
      setValidationErr('Total discount budget must be a non-negative number.');
      return;
    }
    if (!Number.isFinite(maxPct) || maxPct < 0 || maxPct > 80) {
      setValidationErr('Maximum discount percentage must be between 0% and 80%.');
      return;
    }
    if (!Number.isFinite(minPurch) || minPurch < 0) {
      setValidationErr('Minimum purchase amount cannot be negative.');
      return;
    }
    if (margin !== null && (!Number.isFinite(margin) || margin < 0 || margin > 95)) {
      setValidationErr('Expected profit margin must be between 0% and 95% (or leave blank if unavailable).');
      return;
    }
    if (uplift !== null && (!Number.isFinite(uplift) || uplift < 0 || uplift > 200)) {
      setValidationErr('Expected uplift must be between 0% and 200% (or leave blank for segment elasticity).');
      return;
    }
    if (maxPerCust !== null && (!Number.isFinite(maxPerCust) || maxPerCust < 0)) {
      setValidationErr('Max discount amount per customer must be a non-negative number (or leave blank).');
      return;
    }

    const parsedOptions = discountOptionsText
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0 && n <= 80);

    if (discountOptionsText.trim() !== '' && parsedOptions.length === 0) {
      setValidationErr('Discount options must be comma-separated percentages between 1 and 80 (e.g. 5, 10, 15, 20).');
      return;
    }

    const parsedCustomerIds = targetCustomerIdsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setLoading(true);
    api
      .optimizeDiscounts({
        total_budget: budget,
        max_discount_pct: maxPct,
        min_purchase_amount: minPurch,
        discount_options: parsedOptions.length > 0 ? parsedOptions : [5, 10, 15, 20],
        assumed_margin_pct: margin,
        assumed_uplift_pct: uplift,
        max_discount_per_customer: maxPerCust,
        target_segments: [targetSegment],
        target_customer_ids: parsedCustomerIds,
      })
      .then(setData)
      .catch((err) => setApiErr(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    buildAndRun();
  }, [refreshKey]);

  const summary = data?.summary || {};
  const assumptions = data?.assumptions || {};
  const scenarios = data?.scenarios || [];
  const baselineComp = data?.baseline_comparison || [];
  const discountDist = data?.discount_distribution || [];
  const rows = data?.selected_customers || [];

  const budgetChartData = [
    { name: 'Allocated Budget', value: Number(summary.estimated_campaign_cost || 0), color: '#4f46e5' },
    { name: 'Remaining Budget', value: Number(summary.budget_remaining || 0), color: '#cbd5e1' },
  ];

  return (
    <>
      <NoticeBanner type="warn" title="Optimization Assumptions & Causal Transparency">
        {assumptions.causal_disclaimer ||
          'Expected revenue and profit are scenario simulations using your configured margin and simulated uplift assumptions—not experimentally proven causal campaign effects.'}
        {assumptions.formula && <div className="mt-1 font-mono text-[11px]">{assumptions.formula}</div>}
      </NoticeBanner>

      <Card
        title="Constrained Discount Optimization Controls"
        subtitle="Configure budget, discount limits, eligibility rules, and optional margin/uplift assumptions"
        action={
          <div className="flex gap-2 flex-wrap">
            <button
              disabled={!data}
              onClick={() => api.downloadReport('discount_optimization', 'csv').catch((err) => setApiErr(err.message))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              <Download size={13} /> CSV
            </button>
            <button
              disabled={!data}
              onClick={() => api.downloadReport('discount_optimization', 'xlsx').catch((err) => setApiErr(err.message))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50"
            >
              <FileSpreadsheet size={13} /> Excel
            </button>
            <button
              disabled={loading}
              onClick={buildAndRun}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              <Play size={13} /> {loading ? 'Optimizing...' : 'Optimize Discounts'}
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Total Discount Budget</label>
            <input type="number" min="0" value={totalBudget} onChange={(e) => setTotalBudget(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Max Discount (%)</label>
            <input type="number" min="0" max="80" value={maxDiscountPct} onChange={(e) => setMaxDiscountPct(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Discount Options (%)</label>
            <input type="text" value={discountOptionsText} onChange={(e) => setDiscountOptionsText(e.target.value)} placeholder="5, 10, 15, 20" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Min Purchase Amount (optional)</label>
            <input type="number" min="0" value={minPurchaseAmount} onChange={(e) => setMinPurchaseAmount(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Expected Profit Margin % (optional)</label>
            <input type="number" min="0" max="95" value={assumedMarginPct} onChange={(e) => setAssumedMarginPct(e.target.value)} placeholder="Blank = revenue objective" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Expected Uplift % (optional)</label>
            <input type="number" min="0" max="200" value={assumedUpliftPct} onChange={(e) => setAssumedUpliftPct(e.target.value)} placeholder="Blank = segment elasticity" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Target Segment</label>
            <select value={targetSegment} onChange={(e) => setTargetSegment(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs">
              {ALL_SEGMENTS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Specific Customer IDs (optional)</label>
            <input type="text" value={targetCustomerIdsText} onChange={(e) => setTargetCustomerIdsText(e.target.value)} placeholder="e.g. 17850, 13047" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs" />
          </div>
        </div>
        <div className="mt-3 max-w-xs">
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Max Discount Amount / Customer (optional)</label>
          <input type="number" min="0" value={maxDiscountPerCust} onChange={(e) => setMaxDiscountPerCust(e.target.value)} placeholder="Optional currency cap" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs" />
        </div>
      </Card>

      {validationErr && <NoticeBanner type="error" title="Validation Error">{validationErr}</NoticeBanner>}
      {apiErr && <NoticeBanner type="error" title="Optimization Unavailable">{apiErr}</NoticeBanner>}
      {loading && !data && <LoadingState message="Solving Multiple-Choice Knapsack MILP optimization..." />}

      {!loading && !apiErr && data && (
        <>
          {data.status_note && (
            <NoticeBanner type="warn" title={`Solver Notice — ${data.optimization_method}`}>
              {data.status_note}
            </NoticeBanner>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <KpiCard label="Optimized Customers" value={fmtNum(summary.selected_customers_count)} hint={`${fmtNum(summary.eligible_customers)} eligible | ${fmtNum(summary.ineligible_customers)} ineligible`} accent="indigo" />
            <KpiCard label="Allocated Budget" value={fmtMoney(summary.estimated_campaign_cost)} hint={`Remaining: ${fmtMoney(summary.budget_remaining)}`} accent="cyan" />
            <KpiCard label="Budget Utilization" value={`${summary.budget_utilization_pct}%`} hint={`Cap: ${fmtMoney(summary.total_budget)}`} accent="violet" />
            <KpiCard label="Expected Revenue" value={fmtMoney(summary.scenario_expected_revenue)} hint={`Incremental: +${fmtMoney(summary.scenario_incremental_revenue)}`} accent="emerald" />
            <KpiCard
              label="Expected Profit"
              value={summary.scenario_expected_profit !== null && summary.scenario_expected_profit !== undefined ? fmtMoney(summary.scenario_expected_profit) : 'N/A (No Margin)'}
              hint={summary.scenario_incremental_profit !== null && summary.scenario_incremental_profit !== undefined ? `Incremental: +${fmtMoney(summary.scenario_incremental_profit)}` : 'Margin not supplied'}
              accent="emerald"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card title="Budget Utilization" subtitle={`${summary.budget_utilization_pct}% of ${fmtMoney(summary.total_budget)} utilized`}>
              <div className="h-56">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={budgetChartData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>
                      {budgetChartData.map((entry, idx) => <Cell key={idx} fill={entry.color} />)}
                    </Pie>
                    <Tooltip formatter={(v: any) => fmtMoney(v)} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="Discount Distribution" subtitle="Allocated customers per recommended discount %">
              {discountDist.length === 0 ? (
                <EmptyState title="No Discounts Allocated" description="Adjust budget or eligibility thresholds." />
              ) : (
                <div className="h-56">
                  <ResponsiveContainer>
                    <BarChart data={discountDist}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="discount_tier" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="customers" name="Customers" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card title="Before vs After Scenario" subtitle="Baseline holdout vs MILP optimized allocation">
              <div className="h-56">
                <ResponsiveContainer>
                  <BarChart data={scenarios}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="scenario" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: any) => fmtMoney(v)} />
                    <Legend />
                    <Bar dataKey="expected_revenue" name="Expected Revenue" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    {assumptions.assumed_margin_pct !== null && (
                      <Bar dataKey="expected_profit" name="Expected Profit" fill="#10b981" radius={[4, 4, 0, 0]} />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {baselineComp.length > 0 && (
            <Card title={`Solver Benchmark — ${data.optimization_method}`} subtitle="Exact Mixed-Integer Linear Programming vs Greedy Heuristic Baseline">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                      <th className="p-2 text-left">Method</th>
                      <th className="p-2 text-right">Selected Customers</th>
                      <th className="p-2 text-right">Budget Used</th>
                      <th className="p-2 text-right">Expected Revenue</th>
                      <th className="p-2 text-right">Net Objective Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {baselineComp.map((b: any) => (
                      <tr key={b.method} className="border-t border-slate-100">
                        <td className="p-2 font-bold">{b.method}</td>
                        <td className="p-2 text-right">{fmtNum(b.customers_selected)}</td>
                        <td className="p-2 text-right">{fmtMoney(b.budget_used)}</td>
                        <td className="p-2 text-right">{fmtMoney(b.expected_revenue)}</td>
                        <td className="p-2 text-right font-bold text-emerald-700">{fmtMoney(b.net_objective_value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card title="Customer-Wise Discount Recommendations" subtitle="Actual backend optimization results with eligibility and rationale">
            {rows.length === 0 ? (
              <EmptyState title="No Customer Records Found" description="No customers matched your filter criteria." />
            ) : (
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                      <th className="p-2 text-left">Customer ID</th>
                      <th className="p-2 text-left">Segment</th>
                      <th className="p-2 text-right">Predicted CLV</th>
                      <th className="p-2 text-right">Rec. Discount %</th>
                      <th className="p-2 text-right">Est. Discount Amt</th>
                      <th className="p-2 text-right">Est. Exp. Revenue</th>
                      <th className="p-2 text-right">Est. Exp. Profit</th>
                      <th className="p-2 text-left">Eligibility</th>
                      <th className="p-2 text-left">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((c: any) => (
                      <tr key={c.customer_id} className="border-t border-slate-100">
                        <td className="p-2 font-bold">{c.customer_id}</td>
                        <td className="p-2"><SegmentBadge segment={c.segment} /></td>
                        <td className="p-2 text-right">{fmtMoney(c.predicted_clv)}</td>
                        <td className="p-2 text-right font-bold text-indigo-700">{c.recommended_discount_pct}%</td>
                        <td className="p-2 text-right font-semibold">{fmtMoney(c.estimated_discount_amount)}</td>
                        <td className="p-2 text-right">{fmtMoney(c.estimated_expected_revenue)}</td>
                        <td className="p-2 text-right font-semibold text-emerald-700">
                          {c.estimated_expected_profit !== null && c.estimated_expected_profit !== undefined ? fmtMoney(c.estimated_expected_profit) : 'N/A'}
                        </td>
                        <td className="p-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                            c.eligibility === 'Selected (Optimized)'
                              ? 'bg-emerald-100 text-emerald-800'
                              : c.eligibility === 'Eligible (Not Funded)'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}>
                            {c.eligibility}
                          </span>
                        </td>
                        <td className="p-2 text-slate-600 min-w-[260px]">{c.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </>
  );
}
