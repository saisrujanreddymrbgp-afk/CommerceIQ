import React, { useEffect, useState } from 'react';
import { useAuth } from './hooks/useAuth';
import { api, setUnauthorizedHandler } from './services/api';
import LandingPage from './pages/LandingPage';
import AuthPages from './pages/AuthPages';
import AppLayout, { PageId } from './layouts/AppLayout';
import OverviewPage from './pages/OverviewPage';
import DatasetManagementPage from './pages/DatasetManagementPage';
import DataCleaningPage from './pages/DataCleaningPage';
import ClvPredictionPage from './pages/ClvPredictionPage';
import ModelPerformancePage from './pages/ModelPerformancePage';
import SegmentationPage from './pages/SegmentationPage';
import StatisticalAnalysisPage from './pages/StatisticalAnalysisPage';
import DuplicateDetectionPage from './pages/DuplicateDetectionPage';
import PurchasePatternsPage from './pages/PurchasePatternsPage';
import PersonalizedOffersPage from './pages/PersonalizedOffersPage';
import DiscountOptimizationPage from './pages/DiscountOptimizationPage';
import LogicWorkflowPage from './pages/LogicWorkflowPage';
import ReportsPage from './pages/ReportsPage';
import AboutPage from './pages/AboutPage';
import SettingsPage from './pages/SettingsPage';

type ViewMode = 'landing' | 'login' | 'signup' | 'app';

export default function App() {
  const { user, isAuthenticated, login, signup, loginDemo, logout } = useAuth();
  const [view, setView] = useState<ViewMode>(isAuthenticated ? 'app' : 'landing');
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [datasets, setDatasets] = useState<any[]>([]);
  const [activeDataset, setActiveDataset] = useState('');
  const [switchingDataset, setSwitchingDataset] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
      setView('login');
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    if (isAuthenticated) {
      setView('app');
      api.me().catch(() => {
        // 401 handler above clears session & returns to login
      });
    }
  }, [isAuthenticated]);

  const loadDatasets = async () => {
    if (!isAuthenticated) return;
    try {
      const res = await api.getDatasets();
      setDatasets(res.datasets || []);
      setActiveDataset(res.active || '');
    } catch {
      // Token expired or backend restarting
    }
  };

  useEffect(() => {
    loadDatasets();
  }, [isAuthenticated, refreshKey]);

  const triggerRefresh = () => setRefreshKey((k) => k + 1);

  const handleSelectDataset = async (filename: string) => {
    setSwitchingDataset(true);
    try {
      await api.selectDataset(filename, 90);
      setActiveDataset(filename);
      triggerRefresh();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSwitchingDataset(false);
    }
  };

  const handleExploreDemo = async () => {
    try {
      await loginDemo();
      setView('app');
    } catch {
      setView('login');
    }
  };

  if (!isAuthenticated || view !== 'app' || !user) {
    if (view === 'login' || view === 'signup') {
      return (
        <AuthPages
          mode={view}
          onSwitchMode={(m) => setView(m)}
          onBackHome={() => setView('landing')}
          onLogin={async (e, p) => {
            await login(e, p);
            setView('app');
          }}
          onSignup={async (n, e, p) => {
            await signup(n, e, p);
            setView('app');
          }}
          onDemoLogin={async () => {
            await loginDemo();
            setView('app');
          }}
        />
      );
    }
    return (
      <LandingPage
        onSignIn={() => setView('login')}
        onGetStarted={() => setView('signup')}
        onExploreDemo={handleExploreDemo}
      />
    );
  }

  const renderPage = () => {
    switch (activePage) {
      case 'overview':
        return <OverviewPage refreshKey={refreshKey} onNavigate={setActivePage} />;
      case 'datasets':
        return <DatasetManagementPage onUpdated={triggerRefresh} />;
      case 'cleaning':
        return <DataCleaningPage refreshKey={refreshKey} onCleaned={triggerRefresh} />;
      case 'clv':
        return <ClvPredictionPage refreshKey={refreshKey} onRetrained={triggerRefresh} />;
      case 'models':
        return <ModelPerformancePage refreshKey={refreshKey} />;
      case 'segmentation':
        return <SegmentationPage refreshKey={refreshKey} />;
      case 'statistics':
        return <StatisticalAnalysisPage refreshKey={refreshKey} />;
      case 'duplicates':
        return <DuplicateDetectionPage refreshKey={refreshKey} />;
      case 'patterns':
        return <PurchasePatternsPage refreshKey={refreshKey} />;
      case 'offers':
        return <PersonalizedOffersPage refreshKey={refreshKey} />;
      case 'discounts':
        return <DiscountOptimizationPage refreshKey={refreshKey} />;
      case 'workflow':
        return <LogicWorkflowPage />;
      case 'reports':
        return <ReportsPage />;
      case 'about':
        return <AboutPage />;
      case 'settings':
        return (
          <SettingsPage
            user={user}
            onLogout={() => {
              logout();
              setView('landing');
            }}
          />
        );
      default:
        return <OverviewPage refreshKey={refreshKey} onNavigate={setActivePage} />;
    }
  };

  return (
    <AppLayout
      activePage={activePage}
      onNavigate={setActivePage}
      user={user}
      onLogout={() => {
        logout();
        setView('landing');
      }}
      datasets={datasets}
      activeDataset={activeDataset}
      onSelectDataset={handleSelectDataset}
      switchingDataset={switchingDataset}
    >
      {renderPage()}
    </AppLayout>
  );
}
