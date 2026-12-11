import React, { useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { api } from '../services/api';
import { Card, NoticeBanner } from '../components/UI';

const REPORTS = [
  { id: 'dataset_summary', title: 'Dataset Summary', desc: 'Column types, missing counts, unique values, and schema profile.' },
  { id: 'data_quality', title: 'Data Quality & Cleaning', desc: 'Applied cleaning operations, row counts, and quality scores.' },
  { id: 'duplicate_detection', title: 'Duplicate Detection', desc: 'Exact row duplicates and suspicious transaction repeats.' },
  { id: 'clv_predictions', title: 'CLV Predictions', desc: 'Customer-level RFM metrics, historical spend, and predicted CLV.' },
  { id: 'model_evaluation', title: 'Model Evaluation', desc: 'MAE, RMSE, and R² benchmark comparison across all 3 models.' },
  { id: 'customer_segmentation', title: 'Customer Segmentation', desc: 'Segment distribution, revenue share, and average CLV.' },
  { id: 'pca_analysis', title: 'PCA & Product Groups', desc: 'TF-IDF / category product group revenue and order metrics.' },
  { id: 'personalized_offers', title: 'Personalized Offers', desc: 'Explainable customer offer recommendations and reasons.' },
  { id: 'discount_optimization', title: 'Discount Optimization', desc: 'Budget-constrained discount allocations and scenario profit.' },
];

export default function ReportsPage() {
  const [downloading, setDownloading] = useState('');
  const [error, setError] = useState('');

  const handleDownload = async (reportType: string, format: 'csv' | 'xlsx' | 'pdf') => {
    const key = `${reportType}-${format}`;
    setDownloading(key);
    setError('');
    try {
      await api.downloadReport(reportType, format);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDownloading('');
    }
  };

  return (
    <>
      {error && <NoticeBanner type="error" title="Export Error">{error}</NoticeBanner>}
      <NoticeBanner type="info" title="Multi-Format Live Exports">
        Every CSV, Excel (.xlsx), and PDF report is generated directly from your workspace&apos;s actual calculated results.
      </NoticeBanner>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {REPORTS.map((r) => (
          <Card key={r.id} title={r.title} subtitle={r.desc}>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                disabled={downloading === `${r.id}-csv`}
                onClick={() => handleDownload(r.id, 'csv')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50"
              >
                <Download size={13} /> CSV
              </button>
              <button
                disabled={downloading === `${r.id}-xlsx`}
                onClick={() => handleDownload(r.id, 'xlsx')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
              >
                <FileSpreadsheet size={13} /> Excel
              </button>
              <button
                disabled={downloading === `${r.id}-pdf`}
                onClick={() => handleDownload(r.id, 'pdf')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 text-indigo-800 text-xs font-semibold hover:bg-indigo-100"
              >
                <FileText size={13} /> PDF
              </button>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
