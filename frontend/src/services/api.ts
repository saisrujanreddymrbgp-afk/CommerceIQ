const API_BASE = import.meta.env.VITE_API_URL || '/api';

const TOKEN_KEY = 'commerceiq_token';
const USER_KEY = 'commerceiq_user';
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedHandler = fn;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setAuthSession(token: string, user: AuthUser): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuthSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function request<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    if (contentType.includes('application/json')) {
      const err = await res.json().catch(() => ({}));
      msg = err.detail || err.message || msg;
    } else {
      const txt = await res.text().catch(() => '');
      if (txt && !txt.trim().startsWith('<')) {
        msg = txt;
      } else if (res.status >= 500) {
        msg = 'Cannot reach CommerceIQ backend server. Please ensure the backend is running on port 8000.';
      }
    }
    if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/signup') && !path.startsWith('/auth/demo')) {
      clearAuthSession();
      unauthorizedHandler?.();
    }
    throw new Error(msg);
  }

  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res as unknown as T;
}

export const api = {
  // Auth
  signup: (name: string, email: string, password: string) =>
    request('/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    }),
  login: (email: string, password: string) =>
    request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),
  demoLogin: () => request('/auth/demo', { method: 'POST' }),
  me: () => request('/auth/me'),

  // Datasets & Mapping
  getDatasets: () => request('/datasets'),
  selectDataset: (filename: string, horizonDays = 90) =>
    request('/datasets/select', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename, horizon_days: horizonDays }),
    }),
  uploadDataset: (file: File, horizonDays = 90) => {
    const form = new FormData();
    form.append('file', file);
    form.append('horizon_days', String(horizonDays));
    return request('/datasets/upload', { method: 'POST', body: form });
  },
  getDatasetProfile: () => request('/datasets/profile'),
  updateMapping: (columnMapping: Record<string, string>) =>
    request('/datasets/mapping', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ column_mapping: columnMapping }),
    }),
  saveConfig: (payload: {
    config_name: string;
    column_mapping: Record<string, string>;
    cleaning_options: Record<string, boolean>;
    horizon_days: number;
  }) =>
    request('/datasets/configs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  // Cleaning
  getCleaningStatus: () => request('/cleaning/status'),
  applyCleaning: (opts: {
    remove_exact_duplicates: boolean;
    drop_missing_customer_id: boolean;
    drop_invalid_dates: boolean;
    separate_cancellations: boolean;
    remove_invalid_qty_price: boolean;
  }) =>
    request('/cleaning/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    }),

  // Overview, CLV, Models, Segmentation
  getOverview: (params: { dateFrom?: string; dateTo?: string; segment?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.dateFrom) qs.set('date_from', params.dateFrom);
    if (params.dateTo) qs.set('date_to', params.dateTo);
    if (params.segment && params.segment !== 'ALL') qs.set('segment', params.segment);
    return request(`/overview?${qs.toString()}`);
  },
  trainClv: (horizonDays: number) =>
    request('/clv/train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ horizon_days: horizonDays }),
    }),
  getClvModels: () => request('/clv/models'),
  getClvCustomers: (search = '', segment = 'ALL', limit = 100) => {
    const qs = new URLSearchParams({ search, segment, limit: String(limit) });
    return request(`/clv/customers?${qs.toString()}`);
  },
  predictCustomerClv: (customerId: string, modelName?: string) =>
    request('/clv/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_id: customerId, model_name: modelName || null }),
    }),
  getSegmentation: () => request('/segmentation'),

  // Statistics, Duplicates, PCA, Offers, Discounts
  getStatistics: () => request('/statistics'),
  getDuplicates: () => request('/duplicates'),
  reviewDuplicateMatch: (matchId: string, status: string, notes = '') =>
    request('/duplicates/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ match_id: matchId, status, notes }),
    }),
  getPcaPatterns: () => request('/patterns/pca'),
  getOffers: () => request('/offers'),
  optimizeDiscounts: (payload: {
    total_budget: number;
    max_discount_pct: number;
    min_purchase_amount?: number | null;
    discount_options: number[];
    assumed_margin_pct?: number | null;
    assumed_uplift_pct?: number | null;
    max_discount_per_customer?: number | null;
    target_segments: string[];
    target_customer_ids?: string[];
  }) =>
    request('/discounts/optimize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  // Authenticated Report Download (CSV / XLSX / PDF)
  downloadReport: async (reportType: string, format: 'csv' | 'xlsx' | 'pdf') => {
    const token = getStoredToken();
    const res = await fetch(
      `${API_BASE}/reports/download?report_type=${encodeURIComponent(reportType)}&format=${format}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} }
    );
    if (!res.ok) {
      throw new Error(`Failed to export ${format.toUpperCase()} report (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `commerceiq_${reportType}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
