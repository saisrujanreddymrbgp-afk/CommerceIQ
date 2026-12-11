import React, { useEffect, useState } from 'react';
import { ShieldCheck, User } from 'lucide-react';
import { AuthUser, api } from '../services/api';
import { Card, NoticeBanner } from '../components/UI';

export default function SettingsPage({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const [configs, setConfigs] = useState<any[]>([]);

  useEffect(() => {
    api.getDatasets().then((res) => setConfigs(res.saved_configs || [])).catch(() => {});
  }, []);

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card title="Authenticated User Profile" subtitle="Local workspace account & session details">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <User size={22} />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">{user.name}</div>
              <div className="text-xs text-slate-500">{user.email}</div>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
          >
            Sign Out of Workspace
          </button>
        </Card>

        <Card title="Security & Dataset Isolation Architecture" subtitle="Local development security configuration">
          <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
            <div className="flex items-center gap-2 font-bold text-emerald-700">
              <ShieldCheck size={16} /> PBKDF2-HMAC-SHA256 Password Hashing Active
            </div>
            <p>
              Passwords are salted (16-byte OS random salt) and hashed with 200,000 PBKDF2-SHA256 iterations.
              API sessions use HMAC-SHA256 signed Bearer tokens backed by a runtime secret key.
            </p>
            <p>
              Uploaded datasets are stored in isolated per-user directories (`data/uploads/user_&lt;id&gt;`) and
              never shared across accounts.
            </p>
          </div>
        </Card>
      </div>

      <Card title="Saved Dataset Column-Mapping Presets" subtitle="Reusable configurations stored in SQLite">
        {configs.length === 0 ? (
          <NoticeBanner type="info">No saved presets yet. Save one from Dataset Management.</NoticeBanner>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10.5px]">
                <th className="p-2 text-left">Preset Name</th>
                <th className="p-2 text-left">Dataset</th>
                <th className="p-2 text-right">Horizon</th>
                <th className="p-2 text-left">Created</th>
              </tr>
            </thead>
            <tbody>
              {configs.map((c) => (
                <tr key={c.id} className="border-t border-slate-100">
                  <td className="p-2 font-bold">{c.config_name}</td>
                  <td className="p-2">{c.dataset_name}</td>
                  <td className="p-2 text-right">{c.horizon_days} d</td>
                  <td className="p-2 text-slate-500">{String(c.created_at).slice(0, 19)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
