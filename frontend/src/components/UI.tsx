import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, LucideIcon } from 'lucide-react';

export function fmtNum(val: number | string | null | undefined, decimals = 0): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  return Number(val).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtMoney(val: number | string | null | undefined): string {
  return fmtNum(val, 2);
}

export function Card({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bg-white border border-slate-200 rounded-xl p-5 shadow-sm ${className}`}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
          <div>
            {title && <h3 className="text-sm font-bold text-slate-900">{title}</h3>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = 'indigo',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  accent?: 'indigo' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'violet';
}) {
  const styles: Record<string, string> = {
    indigo: 'bg-indigo-50 text-indigo-600',
    cyan: 'bg-cyan-50 text-cyan-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    violet: 'bg-violet-50 text-violet-600',
  };
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-slate-500">{label}</span>
        {Icon && (
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${styles[accent] || styles.indigo}`}>
            <Icon size={16} />
          </div>
        )}
      </div>
      <div className="text-2xl font-extrabold tracking-tight text-slate-900">{value}</div>
      {hint && <div className="text-xs text-slate-500 mt-1">{hint}</div>}
    </div>
  );
}

export function SegmentBadge({ segment }: { segment: string }) {
  const map: Record<string, string> = {
    Champions: 'bg-emerald-100 text-emerald-800',
    'High Value': 'bg-cyan-100 text-cyan-800',
    'Loyal Customers': 'bg-indigo-100 text-indigo-800',
    'Potential Loyalists': 'bg-violet-100 text-violet-800',
    'At Risk': 'bg-amber-100 text-amber-800',
    'Low Value': 'bg-slate-100 text-slate-700',
    Inactive: 'bg-rose-100 text-rose-800',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${map[segment] || 'bg-slate-100 text-slate-700'}`}>
      {segment}
    </span>
  );
}

export function NoticeBanner({
  type = 'info',
  title,
  children,
}: {
  type?: 'info' | 'warn' | 'error' | 'success';
  title?: string;
  children: React.ReactNode;
}) {
  const cls: Record<string, string> = {
    info: 'bg-indigo-50 border-indigo-200 text-indigo-900',
    warn: 'bg-amber-50 border-amber-200 text-amber-900',
    error: 'bg-rose-50 border-rose-200 text-rose-900',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  };
  const Icons = { info: Info, warn: AlertTriangle, error: AlertCircle, success: CheckCircle2 };
  const Icon = Icons[type];
  return (
    <div className={`flex items-start gap-3 p-3.5 rounded-xl border text-xs leading-relaxed ${cls[type]}`}>
      <Icon size={17} className="shrink-0 mt-0.5" />
      <div>
        {title && <div className="font-bold mb-0.5">{title}</div>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function LoadingState({ message = 'Processing analytics & ML pipeline...' }: { message?: string }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-7 flex items-center gap-4 shadow-sm">
      <div className="w-6 h-6 border-2 border-slate-200 border-t-indigo-600 rounded-full animate-spin shrink-0" />
      <div>
        <div className="text-sm font-semibold text-slate-900">{message}</div>
        <div className="text-xs text-slate-500">Computing real features, statistical tests, and model predictions</div>
      </div>
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center">
      <div className="text-base font-bold text-slate-900">{title}</div>
      <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
