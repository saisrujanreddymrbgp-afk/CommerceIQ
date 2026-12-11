import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Database, FileUp, Save } from 'lucide-react';
import { api } from '../services/api';
import { Card, LoadingState, NoticeBanner, fmtNum } from '../components/UI';

export default function DatasetManagementPage({ onUpdated }: { onUpdated: () => void }) {
  const [datasets, setDatasets] = useState<any[]>([]);
  const [savedConfigs, setSavedConfigs] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [configName, setConfigName] = useState('');
  const [horizonDays, setHorizonDays] = useState(90);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [dsRes, profRes] = await Promise.all([api.getDatasets(), api.getDatasetProfile()]);
      setDatasets(dsRes.datasets || []);
      setSavedConfigs(dsRes.saved_configs || []);
      setProfile(profRes.profile);
      setMapping(profRes.profile?.suggested_mapping || {});
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleUpload = async (file: File) => {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const res = await api.uploadDataset(file, horizonDays);
      setMsg(res.message);
      await loadAll();
      onUpdated();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSelect = async (filename: string) => {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const res = await api.selectDataset(filename, horizonDays);
      setMsg(res.message);
      await loadAll();
      onUpdated();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyMapping = async () => {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const res = await api.updateMapping(mapping);
      setProfile(res.profile);
      setMsg(res.message);
      onUpdated();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!configName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.saveConfig({
        config_name: configName.trim(),
        column_mapping: mapping,
        cleaning_options: { remove_exact_duplicates: true, drop_missing_customer_id: true },
        horizon_days: horizonDays,
      });
      setConfigName('');
      await loadAll();
      setMsg('Saved dataset column-mapping configuration for reuse.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !profile) return <LoadingState message="Loading dataset management..." />;

  const rawCols: string[] = profile?.column_names || [];
  const canonicalFields: any[] = profile?.canonical_fields || [];

  return (
    <>
      {error && <NoticeBanner type="error" title="Dataset Error">{error}</NoticeBanner>}
      {msg && <NoticeBanner type="success" title="Updated">{msg}</NoticeBanner>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card
          title="Upload Dataset (CSV, XLSX, Multi-Sheet Excel, ZIP)"
          subtitle="Uploaded files are isolated strictly to your authenticated workspace"
        >
          <div className="mb-3 flex items-center gap-3">
            <label className="text-xs font-semibold text-slate-600">
              CLV Horizon:
              <select
                value={horizonDays}
                onChange={(e) => setHorizonDays(Number(e.target.value))}
                className="ml-2 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value={90}>90 Days</option>
                <option value={180}>180 Days</option>
                <option value={270}>270 Days</option>
              </select>
            </label>
          </div>
          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files?.[0]) handleUpload(e.dataTransfer.files[0]);
            }}
            className="border-2 border-dashed border-slate-300 hover:border-indigo-500 hover:bg-indigo-50/40 rounded-xl p-8 text-center cursor-pointer transition-colors"
          >
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls,.zip"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) handleUpload(e.target.files[0]);
                e.target.value = '';
              }}
            />
            <FileUp size={30} className="mx-auto text-indigo-600 mb-2" />
            <div className="text-sm font-bold text-slate-800">
              {busy ? 'Ingesting & Running ML Pipeline...' : 'Drag & drop or click to upload dataset'}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Supports UCI Online Retail II Excel (.xlsx), multi-sheet workbooks, or any e-commerce CSV
            </p>
          </div>
        </Card>

        <Card title="Your Datasets & Bundled Benchmarks" subtitle="Switch between private uploads and preloaded benchmarks">
          <div className="overflow-y-auto max-h-60">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                  <th className="p-2 text-left">Filename</th>
                  <th className="p-2 text-left">Scope</th>
                  <th className="p-2 text-right">Size</th>
                  <th className="p-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {datasets.map((d) => (
                  <tr key={`${d.source}-${d.filename}`} className="border-t border-slate-100">
                    <td className="p-2 font-semibold">{d.filename}</td>
                    <td className="p-2 text-slate-500">{d.source}</td>
                    <td className="p-2 text-right">{d.size_kb} KB</td>
                    <td className="p-2 text-right">
                      {d.is_active ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                          <CheckCircle2 size={13} /> Active
                        </span>
                      ) : (
                        <button
                          disabled={busy}
                          onClick={() => handleSelect(d.filename)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-indigo-50 text-indigo-700 font-semibold"
                        >
                          <Database size={12} /> Load
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {profile && (
        <>
          {!profile.is_valid_for_clv ? (
            <NoticeBanner type="error" title="Missing Required Fields for CLV Prediction">
              <ul className="list-disc pl-4 space-y-1">
                {(profile.missing_required_fields || []).map((m: string, i: number) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </NoticeBanner>
          ) : profile.derived_revenue_note ? (
            <NoticeBanner type="info" title="Derived Revenue Formula">
              {profile.derived_revenue_note}
            </NoticeBanner>
          ) : null}

          <Card
            title="Intelligent Column Mapping & Configuration"
            subtitle={`Rows: ${fmtNum(profile.rows)} | Columns: ${profile.columns} | Exact Duplicates: ${fmtNum(profile.exact_duplicate_rows)} | Missing Cells: ${fmtNum(profile.total_missing_cells)}`}
            action={
              <div className="flex flex-wrap gap-2">
                <input
                  value={configName}
                  onChange={(e) => setConfigName(e.target.value)}
                  placeholder="Config preset name..."
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
                <button
                  disabled={busy || !configName.trim()}
                  onClick={handleSaveConfig}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
                >
                  <Save size={13} /> Save Preset
                </button>
                <button
                  disabled={busy}
                  onClick={handleApplyMapping}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                >
                  Validate &amp; Apply Mapping
                </button>
              </div>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
              {canonicalFields.map((f) => (
                <div key={f.key} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-slate-800">{f.label}</span>
                    {f.required_for_clv && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">
                        Core
                      </span>
                    )}
                  </div>
                  <select
                    value={mapping[f.key] || '__unmapped__'}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMapping((prev) => {
                        const next = { ...prev };
                        if (val === '__unmapped__') delete next[f.key];
                        else next[f.key] = val;
                        return next;
                      });
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                  >
                    <option value="__unmapped__">— Not Mapped —</option>
                    {rawCols.map((rc) => (
                      <option key={rc} value={rc}>{rc}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            {savedConfigs.length > 0 && (
              <div className="mb-5">
                <div className="text-xs font-bold text-slate-700 mb-2">Saved Configurations (Click to Apply)</div>
                <div className="flex flex-wrap gap-2">
                  {savedConfigs.map((cfg) => (
                    <button
                      key={cfg.id}
                      onClick={() => setMapping(cfg.column_mapping || {})}
                      className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                    >
                      {cfg.config_name} ({cfg.dataset_name})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                    <th className="p-2 text-left">Column</th>
                    <th className="p-2 text-left">Type</th>
                    <th className="p-2 text-right">Missing</th>
                    <th className="p-2 text-right">Unique</th>
                    <th className="p-2 text-left">Sample</th>
                  </tr>
                </thead>
                <tbody>
                  {(profile.column_profiles || []).map((c: any) => (
                    <tr key={c.column} className="border-t border-slate-100">
                      <td className="p-2 font-bold">{c.column}</td>
                      <td className="p-2"><span className="px-2 py-0.5 rounded bg-slate-100">{c.dtype}</span></td>
                      <td className="p-2 text-right">{fmtNum(c.missing_count)} ({c.missing_pct}%)</td>
                      <td className="p-2 text-right">{fmtNum(c.unique_count)}</td>
                      <td className="p-2 text-slate-500 truncate max-w-[200px]">{c.sample_value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Dataset Preview (First 20 Rows)">
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                    {rawCols.map((c) => <th key={c} className="p-2 text-left whitespace-nowrap">{c}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {(profile.preview || []).map((row: any, i: number) => (
                    <tr key={i} className="border-t border-slate-100">
                      {rawCols.map((c) => (
                        <td key={c} className="p-2 whitespace-nowrap">{row[c] ?? '—'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
