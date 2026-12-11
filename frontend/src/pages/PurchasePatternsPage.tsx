import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { Card, EmptyState, LoadingState, NoticeBanner, fmtMoney, fmtNum } from '../components/UI';

const CLUSTER_COLORS = ['#4f46e5', '#10b981', '#06b6d4', '#f59e0b'];

export default function PurchasePatternsPage({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<any>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .getPcaPatterns()
      .then((res) => {
        setData(res);
        if (res?.pca_scatter?.length > 0) {
          setSelectedCustomerId(res.pca_scatter[0].customer_id);
        } else {
          setSelectedCustomerId('');
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading) return <LoadingState message="Running TF-IDF product clustering & PCA..." />;
  if (error) return <NoticeBanner type="error" title="PCA Error">{error}</NoticeBanner>;
  if (!data || !data.explained_variance || data.explained_variance.length === 0) {
    return <EmptyState title="PCA Analysis Unavailable" description="Upload and validate a dataset with customer transactions to run TF-IDF product grouping and PCA." />;
  }

  const {
    grouping_explanation,
    pca_explanation,
    matrix_shape = {},
    explained_variance = [],
    pca_scatter = [],
    loadings = [],
    cluster_summary = [],
    product_groups = [],
  } = data;

  const selectedPoint = pca_scatter.find((p: any) => p.customer_id === selectedCustomerId);
  const clusters = Array.from(new Set(pca_scatter.map((p: any) => p.purchase_cluster))) as string[];

  return (
    <>
      <NoticeBanner type="info" title="Product Grouping & PCA Methodology">
        <div>{grouping_explanation}</div>
        <div className="mt-1">{pca_explanation}</div>
      </NoticeBanner>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card
          title="PCA Explained Variance (Scree Plot)"
          subtitle={`Customer × Product Group Matrix: ${fmtNum(matrix_shape.customers)} × ${fmtNum(matrix_shape.product_groups)}`}
        >
          <div className="h-72">
            <ResponsiveContainer>
              <ComposedChart data={explained_variance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="component" />
                <YAxis unit="%" />
                <Tooltip />
                <Legend />
                <Bar dataKey="variance_pct" name="Individual Variance (%)" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                <Line type="monotone" dataKey="cumulative_pct" name="Cumulative Variance (%)" stroke="#10b981" strokeWidth={2.5} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card
          title="2D PCA Customer Projection (PC1 vs PC2)"
          subtitle="Click a point or select a customer below to inspect purchasing cluster"
          action={
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
            >
              {pca_scatter.slice(0, 100).map((p: any) => (
                <option key={p.customer_id} value={p.customer_id}>
                  Customer {p.customer_id} ({p.purchase_cluster})
                </option>
              ))}
            </select>
          }
        >
          <div className="h-60">
            <ResponsiveContainer>
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" dataKey="pc1" name="PC1" />
                <YAxis type="number" dataKey="pc2" name="PC2" />
                <Tooltip />
                <Legend />
                {clusters.map((cl, i) => (
                  <Scatter
                    key={cl}
                    name={cl}
                    data={pca_scatter.filter((p: any) => p.purchase_cluster === cl)}
                    fill={CLUSTER_COLORS[i % CLUSTER_COLORS.length]}
                    onClick={(pt: any) => pt?.customer_id && setSelectedCustomerId(pt.customer_id)}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          {selectedPoint && (
            <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs flex flex-wrap gap-4">
              <span><strong>Customer:</strong> {selectedPoint.customer_id}</span>
              <span><strong>Cluster:</strong> {selectedPoint.purchase_cluster}</span>
              <span><strong>Top Group:</strong> {selectedPoint.top_group}</span>
              <span><strong>PC1 / PC2:</strong> {selectedPoint.pc1} / {selectedPoint.pc2}</span>
              <span><strong>Total Spend:</strong> {fmtMoney(selectedPoint.total_spend)}</span>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card title="Purchasing Archetype Clusters" subtitle="MiniBatchKMeans clusters in reduced PCA space">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                <th className="p-2 text-left">Cluster</th>
                <th className="p-2 text-right">Customers</th>
                <th className="p-2 text-right">Avg Spend</th>
                <th className="p-2 text-right">Avg CLV</th>
                <th className="p-2 text-left">Dominant Group</th>
              </tr>
            </thead>
            <tbody>
              {cluster_summary.map((c: any) => (
                <tr key={c.cluster} className="border-t border-slate-100">
                  <td className="p-2 font-bold">{c.cluster}</td>
                  <td className="p-2 text-right">{fmtNum(c.customers)}</td>
                  <td className="p-2 text-right">{fmtMoney(c.avg_spend)}</td>
                  <td className="p-2 text-right font-semibold text-indigo-600">{fmtMoney(c.avg_clv)}</td>
                  <td className="p-2">{c.dominant_product_group}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Product-Group Insights (TF-IDF + MiniBatchKMeans / Categories)">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={product_groups} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" />
                <YAxis type="category" dataKey="group" width={135} tick={{ fontSize: 10.5 }} />
                <Tooltip formatter={(v: any) => fmtMoney(v)} />
                <Bar dataKey="revenue" name="Revenue" fill="#06b6d4" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {loadings.length > 0 && (
        <Card title="Category Contributions (PCA Component Loadings)" subtitle="How each product category contributes to PC1 and PC2 axes">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                  <th className="p-2 text-left">Product Category / Group</th>
                  <th className="p-2 text-right">PC1 Loading</th>
                  <th className="p-2 text-right">PC2 Loading</th>
                </tr>
              </thead>
              <tbody>
                {loadings.map((l: any) => (
                  <tr key={l.group} className="border-t border-slate-100">
                    <td className="p-2 font-bold">{l.group}</td>
                    <td className="p-2 text-right font-semibold text-indigo-700">{l.pc1_loading}</td>
                    <td className="p-2 text-right font-semibold text-cyan-700">{l.pc2_loading}</td>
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
