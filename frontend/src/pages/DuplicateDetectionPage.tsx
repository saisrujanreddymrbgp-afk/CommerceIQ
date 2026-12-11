import React, { useEffect, useState } from 'react';
import { Check, Download, GitMerge, RotateCcw, X } from 'lucide-react';
import { api } from '../services/api';
import { Card, EmptyState, KpiCard, LoadingState, NoticeBanner, fmtNum } from '../components/UI';

export default function DuplicateDetectionPage({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'exact' | 'transaction' | 'entity'>('exact');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    api
      .getDuplicates()
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [refreshKey]);

  const handleReview = async (matchId: string, status: string) => {
    try {
      const updated = await api.reviewDuplicateMatch(matchId, status);
      setData(updated);
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading && !data) return <LoadingState message="Running 4-level duplicate & entity detection..." />;
  if (error) return <NoticeBanner type="error" title="Duplicate Detection Error">{error}</NoticeBanner>;
  if (!data) return null;

  const rep = data.report || {};
  const exactRows = data.exact_duplicates || [];
  const txnDups = data.transaction_duplicates || [];
  const matches = data.customer_matches || [];
  const entityGroups = data.entity_groups || [];
  const auditHistory = data.audit_history || [];

  return (
    <>
      {rep.limitation_notice && (
        <NoticeBanner type="warn" title="Important Dataset Limitation (No PII Identifiers)">
          {rep.limitation_notice}
        </NoticeBanner>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total Records Scanned" value={fmtNum(rep.total_records)} icon={GitMerge} accent="indigo" />
        <KpiCard label="Level 1: Exact Duplicates" value={fmtNum(rep.exact_duplicates)} hint="Identical repeated rows" accent="rose" />
        <KpiCard label="Level 2: Suspicious Txns" value={fmtNum(rep.suspicious_transaction_duplicates)} hint="Multi-item invoices excluded" accent="amber" />
        <KpiCard label="Level 3: Customer Matches" value={fmtNum(rep.possible_customer_matches)} hint={rep.has_real_pii ? 'Manual review required' : 'Disabled (no PII)'} accent="cyan" />
      </div>

      <Card
        title="4-Level Duplicate Audit Explorer"
        subtitle="Switch between Exact Row Duplicates, Suspicious Transaction Patterns, and Customer Entity Resolution"
        action={
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={() => api.downloadReport('duplicate_detection', 'csv')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50"
            >
              <Download size={13} /> Export Duplicate CSV
            </button>
          </div>
        }
      >
        <div className="flex gap-2 mb-4 flex-wrap">
          <button
            onClick={() => setTab('exact')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold ${tab === 'exact' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Level 1: Exact Duplicates ({fmtNum(rep.exact_duplicates)})
          </button>
          <button
            onClick={() => setTab('transaction')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold ${tab === 'transaction' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Level 2: Transaction Duplicates ({fmtNum(rep.suspicious_transaction_duplicates)})
          </button>
          <button
            onClick={() => setTab('entity')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold ${tab === 'entity' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Level 3: Customer Entity Resolution ({fmtNum(rep.possible_customer_matches)})
          </button>
        </div>

        {tab === 'exact' && (
          exactRows.length === 0 ? (
            <EmptyState title="No exact duplicate rows detected" description="Every row in the uploaded dataset is unique." />
          ) : (
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                    {Object.keys(exactRows[0]).map((col) => (
                      <th key={col} className="p-2 text-left whitespace-nowrap">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {exactRows.map((row: any, idx: number) => (
                    <tr key={idx} className="border-t border-slate-100">
                      {Object.keys(exactRows[0]).map((col) => (
                        <td key={col} className="p-2 whitespace-nowrap">{row[col] ?? '—'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === 'transaction' && (
          txnDups.length === 0 ? (
            <EmptyState
              title="No suspicious transaction duplicates"
              description="Legitimate multi-item invoices with distinct products are preserved and not misclassified as duplicates."
            />
          ) : (
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                    <th className="p-2 text-left">Invoice ID</th>
                    <th className="p-2 text-left">Product ID</th>
                    <th className="p-2 text-right">Repeats</th>
                    <th className="p-2 text-left">Consistency</th>
                    <th className="p-2 text-left">Customers</th>
                    <th className="p-2 text-left">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {txnDups.map((t: any, i: number) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="p-2 font-bold">{t.invoice_id}</td>
                      <td className="p-2">{t.product_id}</td>
                      <td className="p-2 text-right font-bold">{t.occurrences}</td>
                      <td className="p-2"><span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">{t.consistency}</span></td>
                      <td className="p-2">{t.customers}</td>
                      <td className="p-2 text-slate-600">{t.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === 'entity' && (
          !rep.has_real_pii ? (
            <EmptyState
              title="Customer Entity Resolution Requires PII Columns"
              description="Upload a dataset containing Email, Phone Number, Customer Name, or Address to run fuzzy customer profile matching. Distinct anonymous Customer IDs are never falsely merged."
            />
          ) : matches.length === 0 ? (
            <EmptyState title="No fuzzy customer duplicates found" description="All customer profiles appear distinct." />
          ) : (
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                    <th className="p-2 text-left">Customer A</th>
                    <th className="p-2 text-left">Customer B</th>
                    <th className="p-2 text-right">Score</th>
                    <th className="p-2 text-left">Matching Reasons</th>
                    <th className="p-2 text-left">Status</th>
                    <th className="p-2 text-left">Review</th>
                  </tr>
                </thead>
                <tbody>
                  {matches.map((m: any) => (
                    <tr key={m.match_id} className="border-t border-slate-100">
                      <td className="p-2 font-bold">{m.customer_a}</td>
                      <td className="p-2 font-bold">{m.customer_b}</td>
                      <td className="p-2 text-right font-bold text-indigo-600">{m.confidence_score}% ({m.confidence_level || 'Med'})</td>
                      <td className="p-2 text-slate-600">{m.matching_reasons}</td>
                      <td className="p-2 font-semibold">{m.review_status}</td>
                      <td className="p-2 flex gap-1.5">
                        <button onClick={() => handleReview(m.match_id, 'approved')} className="px-2 py-1 rounded bg-emerald-600 text-white" title="Confirm & Consolidate"><Check size={12} /></button>
                        <button onClick={() => handleReview(m.match_id, 'rejected')} className="px-2 py-1 rounded bg-rose-600 text-white" title="Reject"><X size={12} /></button>
                        <button onClick={() => handleReview(m.match_id, 'pending')} className="px-2 py-1 rounded bg-slate-200 text-slate-700" title="Reset"><RotateCcw size={12} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </Card>

      {entityGroups.length > 0 && (
        <Card title="Graph-Based Entity Groups" subtitle="Connected components of potential duplicate customer records">
          <div className="flex flex-wrap gap-3">
            {entityGroups.map((g: any) => (
              <div key={g.group_id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="font-bold text-indigo-700">{g.group_id} ({g.size} records)</div>
                <div className="text-slate-700 mt-0.5">{(g.customer_ids || []).join(' ↔ ')}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {auditHistory.length > 0 && (
        <Card title="Customer Consolidation Audit History" subtitle="Manual review decisions persisted in SQLite">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                <th className="p-2 text-left">Primary ID</th>
                <th className="p-2 text-left">Linked ID</th>
                <th className="p-2 text-left">Action</th>
                <th className="p-2 text-left">Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {auditHistory.map((a: any) => (
                <tr key={a.id} className="border-t border-slate-100">
                  <td className="p-2 font-bold">{a.primary_customer_id}</td>
                  <td className="p-2 font-bold">{a.merged_customer_id}</td>
                  <td className="p-2">{a.action}</td>
                  <td className="p-2 text-slate-500">{String(a.created_at).slice(0, 19)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
