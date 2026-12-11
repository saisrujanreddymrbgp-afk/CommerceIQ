import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  BrainCircuit,
  Database,
  FileSpreadsheet,
  GitMerge,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Percent,
  Settings,
  Sigma,
  Sparkles,
  Tag,
  Users,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { AuthUser } from '../services/api';
import { Logo } from '../components/Logo';

export type PageId =
  | 'overview'
  | 'datasets'
  | 'cleaning'
  | 'clv'
  | 'models'
  | 'segmentation'
  | 'statistics'
  | 'duplicates'
  | 'patterns'
  | 'offers'
  | 'discounts'
  | 'workflow'
  | 'reports'
  | 'about'
  | 'settings';

export const SIDEBAR_ITEMS: { id: PageId; label: string; icon: any }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'datasets', label: 'Dataset Management', icon: Database },
  { id: 'cleaning', label: 'Data Cleaning', icon: Wrench },
  { id: 'clv', label: 'CLV Prediction', icon: Sparkles },
  { id: 'models', label: 'Model Performance', icon: BrainCircuit },
  { id: 'segmentation', label: 'Customer Segmentation', icon: Users },
  { id: 'statistics', label: 'Statistical Analysis', icon: Sigma },
  { id: 'duplicates', label: 'Duplicate Detection', icon: GitMerge },
  { id: 'patterns', label: 'Purchase Pattern Analysis', icon: Layers },
  { id: 'offers', label: 'Personalized Offers', icon: Tag },
  { id: 'discounts', label: 'Discount Optimization', icon: Percent },
  { id: 'workflow', label: 'Logic & Workflow', icon: Workflow },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'about', label: 'About Project', icon: BookOpen },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface AppLayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  user: AuthUser;
  onLogout: () => void;
  datasets: { filename: string; source: string; size_kb: number; is_active: boolean }[];
  activeDataset: string;
  onSelectDataset: (filename: string) => void;
  switchingDataset: boolean;
  children: React.ReactNode;
}

export default function AppLayout({
  activePage,
  onNavigate,
  user,
  onLogout,
  datasets,
  activeDataset,
  onSelectDataset,
  switchingDataset,
  children,
}: AppLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const current = SIDEBAR_ITEMS.find((i) => i.id === activePage) || SIDEBAR_ITEMS[0];

  const renderNav = () => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
      {SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activePage === item.id;
        return (
          <button
            key={item.id}
            onClick={() => {
              onNavigate(item.id);
              setMobileOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all text-left ${
              active
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold shadow-md shadow-blue-900/40'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Icon size={16} className={active ? 'text-cyan-300' : 'text-slate-400'} />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#070b1d] text-slate-100 flex-col shrink-0 border-r border-slate-800 sticky top-0 h-screen">
        <div className="px-4 py-4 border-b border-white/10">
          <Logo size={32} lightText showTagline />
        </div>
        {renderNav()}
        <div className="p-3.5 border-t border-white/10 text-xs text-slate-400">
          <div className="font-semibold text-slate-200 truncate">{user.name}</div>
          <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-[#070b1d] text-slate-100 flex flex-col h-full">
            <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
              <Logo size={28} lightText />
              <button onClick={() => setMobileOpen(false)} className="text-slate-400 hover:text-white">
                <X size={18} />
              </button>
            </div>
            {renderNav()}
          </div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-5 lg:px-7 py-3 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
            >
              <Menu size={18} />
            </button>
            <div>
              <h1 className="text-base lg:text-lg font-extrabold text-slate-900 tracking-tight">{current.label}</h1>
              <p className="text-[11.5px] text-slate-500">
                Active dataset: <span className="font-semibold text-indigo-600">{activeDataset || 'None'}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {datasets.length > 0 && (
              <select
                value={activeDataset}
                disabled={switchingDataset}
                onChange={(e) => onSelectDataset(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-indigo-500 max-w-[240px]"
              >
                {datasets.map((d) => (
                  <option key={`${d.source}-${d.filename}`} value={d.filename}>
                    {d.filename} ({d.source})
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="hidden sm:block text-right">
                <div className="text-xs font-bold text-slate-800">{user.name}</div>
                <div className="text-[10.5px] text-slate-500">Authenticated</div>
              </div>
              <button
                onClick={onLogout}
                title="Logout"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <LogOut size={14} /> Logout
              </button>
            </div>
          </div>
        </header>

        <main className="p-5 lg:p-7 max-w-[1440px] w-full mx-auto space-y-5">{children}</main>
      </div>
    </div>
  );
}
