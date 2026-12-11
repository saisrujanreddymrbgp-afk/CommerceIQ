import React, { useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Database,
  FileSpreadsheet,
  GitMerge,
  Layers,
  Percent,
  ShieldCheck,
  Sigma,
  Sparkles,
  Tag,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import Hero3DScene from '../components/Hero3DScene';
import Ecommerce3DShowcase from '../components/Ecommerce3DShowcase';

interface LandingPageProps {
  onSignIn: () => void;
  onGetStarted: () => void;
  onExploreDemo: () => void;
}

const FEATURES = [
  {
    icon: Sparkles,
    title: 'Customer Lifetime Value Prediction',
    desc: 'Forecast 90-, 180-, and 270-day future customer spend using leak-free temporal observation windows.',
    tech: 'Temporal Split + Joblib',
  },
  {
    icon: BrainCircuit,
    title: 'Machine Learning Model Comparison',
    desc: 'Benchmark Median Baseline, Random Forest Regressor, and HistGradientBoosting across MAE, RMSE, and R².',
    tech: 'Scikit-Learn Ensemble',
  },
  {
    icon: Users,
    title: 'Intelligent Customer Segmentation',
    desc: 'Classify buyers into Champions, High Value, Loyal, Potential Loyalists, At Risk, and Inactive cohorts.',
    tech: 'RFM + CLV Quintiles',
  },
  {
    icon: Sigma,
    title: 'Statistical CLV Analysis',
    desc: 'Compute moments, percentiles, skewness, kurtosis, and formal Shapiro-Wilk / KS log-normality tests.',
    tech: 'SciPy Hypothesis Tests',
  },
  {
    icon: GitMerge,
    title: 'Duplicate Customer & Transaction Detection',
    desc: '4-level exact, transaction-level, and PII-aware fuzzy entity resolution with human-in-the-loop review.',
    tech: '4-Level Fuzzy Audit',
  },
  {
    icon: Layers,
    title: 'PCA Purchase Pattern Analysis',
    desc: 'Apply TF-IDF + MiniBatchKMeans product grouping and PCA dimensionality reduction on spending matrices.',
    tech: 'TF-IDF + PCA',
  },
  {
    icon: Tag,
    title: 'Personalized Offer Recommendations',
    desc: 'Generate transparent loyalty, cross-sell, and win-back recommendations backed by customer metrics.',
    tech: 'Explainable Policy Engine',
  },
  {
    icon: Percent,
    title: 'Budget-Constrained Discount Optimization',
    desc: 'Allocate promotional discounts within fixed budget and margin guardrails using scenario simulation.',
    tech: 'Knapsack Optimizer',
  },
];

const PIPELINE_STEPS = [
  { name: 'Upload Dataset', engine: 'OpenPyXL / Pandas', detail: 'Ingests CSV, multi-sheet XLSX, or ZIP with automatic schema detection and column mapping.' },
  { name: 'Clean Data', engine: 'Rule Audit Engine', detail: 'Detects missing values, exact duplicates, negative prices, and separates returns from positive sales.' },
  { name: 'Extract Features', engine: 'RFM + Cadence', detail: 'Computes Recency, Frequency, Monetary, AOV, purchase interval, and product diversity strictly pre-cutoff.' },
  { name: 'Predict CLV', engine: 'RF / HistGBR / Median', detail: 'Trains and benchmarks 3 regressors over 90-, 180-, or 270-day future revenue proxy windows.' },
  { name: 'Segment Customers', engine: 'RFM + CLV Rules', detail: 'Assigns Champions, High Value, Loyal, Potential Loyalists, At Risk, Low Value, and Inactive tiers.' },
  { name: 'Analyze Patterns', engine: 'TF-IDF + PCA', detail: 'Clusters product descriptions with MiniBatchKMeans and projects customer preferences onto 2D PCA axes.' },
  { name: 'Recommend Offers', engine: 'Explainable Rules', detail: 'Matches each customer segment and cadence profile to an understandable retention or loyalty offer.' },
  { name: 'Optimize Discounts', engine: 'Knapsack Simulation', detail: 'Maximizes scenario profit within your promotional budget, margin floor, and per-customer discount cap.' },
  { name: 'Generate Insights', engine: 'CSV / XLSX / PDF', detail: 'Delivers interactive Recharts dashboards and multi-format downloadable academic & business reports.' },
];

const PREVIEW_TABS = [
  {
    id: 'clv',
    label: 'CLV Forecasting',
    badge: '90 / 180 / 270-Day Horizons',
    title: 'Leak-Free Temporal CLV Benchmarking',
    desc: 'Strict observation/target time cutoffs prevent future leakage while comparing Median Baseline, Random Forest, and HistGradientBoosting.',
    bars: [42, 58, 64, 79, 86, 94],
    stats: [
      { k: 'Models Benchmarked', v: '3 Regressors' },
      { k: 'Evaluation Metrics', v: 'MAE · RMSE · R²' },
      { k: 'Persistence', v: 'Joblib + SQLite' },
    ],
  },
  {
    id: 'segments',
    label: 'RFM Segmentation',
    badge: 'Empirical Cohort Rules',
    title: 'Actionable Customer Value Tiers',
    desc: 'Segments are justified by empirical RFM quintiles and predicted CLV without inventing unsupported labels on small datasets.',
    bars: [90, 74, 62, 48, 35, 22],
    stats: [
      { k: 'Core Tiers', v: 'Up to 7 Segments' },
      { k: 'Dimensions', v: 'R · F · M · CLV' },
      { k: 'Visuals', v: 'Scatter & Share' },
    ],
  },
  {
    id: 'pca',
    label: 'PCA & TF-IDF',
    badge: 'Unsupervised Discovery',
    title: 'Semantic Product Groups & PCA Projection',
    desc: 'When categories are absent, CommerceIQ cleans product descriptions, applies TF-IDF + MiniBatchKMeans, and reduces spend matrices via PCA.',
    bars: [68, 52, 41, 29, 18, 12],
    stats: [
      { k: 'Text Clustering', v: 'TF-IDF + KMeans' },
      { k: 'Projection', v: 'PC1 vs PC2' },
      { k: 'Variance Tracking', v: 'Scree Plot' },
    ],
  },
  {
    id: 'optimizer',
    label: 'Budget Optimizer',
    badge: 'Scenario Simulation',
    title: 'Margin-Safe Promotional Allocation',
    desc: 'Allocates discounts under explicit budget caps and profit margin assumptions, comparing Conservative, Current, and Aggressive scenarios.',
    bars: [55, 72, 88, 95, 81, 67],
    stats: [
      { k: 'Allocation', v: 'Greedy Knapsack' },
      { k: 'Guardrails', v: 'Budget & Max Cap' },
      { k: 'Transparency', v: 'Simulated Notice' },
    ],
  },
];

const TECH_STACK = [
  { name: 'React + TypeScript', role: 'Modular SaaS UI & Type Safety', icon: Activity },
  { name: 'Tailwind + Framer Motion', role: 'Scroll Physics & 3D Interactions', icon: Sparkles },
  { name: 'FastAPI + Pydantic', role: 'High-Speed Python REST API', icon: Cpu },
  { name: 'Scikit-Learn + SciPy', role: 'RF, HistGBR, PCA, TF-IDF & Stats', icon: BrainCircuit },
  { name: 'Pandas + OpenPyXL', role: 'Multi-Sheet Excel & CSV Ingestion', icon: FileSpreadsheet },
  { name: 'SQLite + PBKDF2 Auth', role: 'User Isolation & Audit Storage', icon: ShieldCheck },
];

export default function LandingPage({ onSignIn, onGetStarted, onExploreDemo }: LandingPageProps) {
  const [activePipelineIdx, setActivePipelineIdx] = useState(0);
  const [activeFeatureIdx, setActiveFeatureIdx] = useState<number | null>(0);
  const [activePreviewId, setActivePreviewId] = useState('clv');

  // Page-wide scroll progress bar
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  // Hero scroll parallax
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroVisualY = useTransform(heroScroll, [0, 1], [0, 70]);
  const heroTextY = useTransform(heroScroll, [0, 1], [0, 35]);
  const heroOpacity = useTransform(heroScroll, [0, 0.85], [1, 0.25]);

  // 3D card pointer tilt
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { stiffness: 140, damping: 20 });
  const springY = useSpring(mouseY, { stiffness: 140, damping: 20 });
  const rotateY = useTransform(springX, [-0.5, 0.5], [-10, 10]);
  const rotateX = useTransform(springY, [-0.5, 0.5], [10, -10]);

  const handleHeroCardMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleHeroCardLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const activePreview = PREVIEW_TABS.find((t) => t.id === activePreviewId) || PREVIEW_TABS[0];
  const activeStep = PIPELINE_STEPS[activePipelineIdx];

  return (
    <div className="min-h-screen bg-[#050816] text-slate-100 relative overflow-x-hidden">
      {/* Scroll Progress Indicator */}
      <motion.div
        style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
        className="fixed top-0 left-0 right-0 h-[3px] z-50 bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500"
      />

      {/* Ambient Grid & Animated Glow Orbs */}
      <div className="pointer-events-none fixed inset-0 bg-grid-navy opacity-70" />
      <motion.div
        animate={{ x: [0, 30, 0], y: [0, -20, 0] }}
        transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full bg-blue-600/20 blur-[130px]"
      />
      <motion.div
        animate={{ x: [0, -30, 0], y: [0, 25, 0] }}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute top-40 -right-40 w-[520px] h-[520px] rounded-full bg-violet-600/20 blur-[130px]"
      />

      {/* A. Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#050816]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <a href="#home" className="focus:outline-none">
            <Logo size={34} lightText />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#home" className="hover:text-cyan-400 transition-colors">Home</a>
            <a href="#features" className="hover:text-cyan-400 transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-cyan-400 transition-colors">How It Works</a>
            <a href="#preview" className="hover:text-cyan-400 transition-colors">Preview</a>
            <a href="#technology" className="hover:text-cyan-400 transition-colors">Technology</a>
            <a href="#about" className="hover:text-cyan-400 transition-colors">About</a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={onSignIn}
              className="px-4 py-2 text-sm font-semibold text-slate-200 hover:text-white transition-colors"
            >
              Sign In
            </button>
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={onGetStarted}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:brightness-110 shadow-lg shadow-indigo-500/25 transition-all"
            >
              Get Started
            </motion.button>
          </div>
        </div>
      </header>

      {/* B. Hero Section with 3D WebGL + Scroll Parallax */}
      <section ref={heroRef} id="home" className="relative pt-14 pb-16 lg:pt-20 lg:pb-24 px-6">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-12 items-center">
          <motion.div
            style={{ y: heroTextY, opacity: heroOpacity }}
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-400/30 bg-cyan-500/10 text-cyan-300 text-xs font-semibold">
              <Sparkles size={13} />
              Turn E-Commerce Data Into Intelligent Business Decisions
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[52px] font-black tracking-tight leading-[1.08] text-white">
              Understand Every Customer.{' '}
              <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-violet-400 bg-clip-text text-transparent">
                Predict Their Lifetime Value.
              </span>{' '}
              Optimize Every Offer.
            </h1>

            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              CommerceIQ transforms e-commerce transactions into actionable customer intelligence through
              machine learning, statistical analysis, identity resolution and intelligent discount optimization.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={onExploreDemo}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:brightness-110 shadow-xl shadow-blue-600/25 transition-all"
              >
                Explore CommerceIQ <ArrowRight size={16} />
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={onGetStarted}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-sm text-slate-200 border border-white/15 bg-white/5 hover:bg-white/10 transition-all"
              >
                Get Started
              </motion.button>
            </div>
          </motion.div>

          {/* Interactive 3D WebGL Scene + 3D Perspective Tilt Demo Preview */}
          <motion.div
            style={{ y: heroVisualY, perspective: 1200 }}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.1 }}
            onMouseMove={handleHeroCardMove}
            onMouseLeave={handleHeroCardLeave}
            className="lg:col-span-6 relative min-h-[470px] flex items-center justify-center"
          >
            <div className="absolute -inset-8 z-0 opacity-90">
              <Hero3DScene />
            </div>

            <motion.div
              style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
              className="relative z-10 w-full glass-card rounded-2xl p-5 shadow-2xl shadow-indigo-950/70 border border-cyan-400/25"
            >
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <span className="ml-2 text-xs font-semibold text-slate-300">CommerceIQ 3D Intelligence</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wider bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                  Illustrative Demo Preview
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                  <div className="text-[11px] text-slate-400">Predicted CLV (90d)</div>
                  <div className="text-lg font-extrabold text-cyan-300 mt-1">1,420.50</div>
                  <div className="text-[10px] text-emerald-400 mt-0.5">Sample Demo Metric</div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                  <div className="text-[11px] text-slate-400">Champion Model</div>
                  <div className="text-sm font-bold text-white mt-1.5">HistGBR</div>
                  <div className="text-[10px] text-violet-300 mt-0.5">MAE / RMSE / R²</div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                  <div className="text-[11px] text-slate-400">Budget Utilized</div>
                  <div className="text-lg font-extrabold text-emerald-400 mt-1">94.2%</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Scenario Proxy</div>
                </div>
              </div>

              <div className="rounded-xl bg-white/5 border border-white/10 p-4 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-slate-200">Revenue &amp; CLV Trajectory (Demo)</span>
                  <TrendingUp size={15} className="text-cyan-400" />
                </div>
                <div className="flex items-end gap-2 h-24">
                  {[38, 52, 46, 65, 72, 68, 84, 92, 88, 100].map((h, i) => (
                    <motion.div
                      key={i}
                      initial={{ height: 8 }}
                      animate={{ height: `${h}%` }}
                      transition={{ duration: 0.6, delay: 0.15 + i * 0.05 }}
                      className="flex-1 rounded-t-md bg-gradient-to-t from-blue-600 via-cyan-500 to-violet-400 opacity-90"
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                  <div className="text-[11px] font-semibold text-slate-300 mb-2">Customer Segments (Demo)</div>
                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between"><span className="text-emerald-300">Champions</span><span>22%</span></div>
                    <div className="flex justify-between"><span className="text-cyan-300">Loyal Customers</span><span>31%</span></div>
                    <div className="flex justify-between"><span className="text-amber-300">At Risk</span><span>18%</span></div>
                  </div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                  <div className="text-[11px] font-semibold text-slate-300 mb-2">Discount Optimization</div>
                  <div className="text-[11px] text-slate-400 leading-relaxed">
                    Margin-safe budget allocation across targeted RFM cohorts with explainable offers.
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>

        {/* Animated Scroll Cue */}
        <motion.a
          href="#features"
          animate={{ y: [0, 7, 0] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="mt-10 mx-auto flex flex-col items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-cyan-300 w-fit"
        >
          <span>Scroll to explore modules</span>
          <ArrowDown size={15} />
        </motion.a>
      </section>

      {/* C. Trust / Technology Strip */}
      <motion.section
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 0.5 }}
        className="border-y border-white/10 bg-white/[0.02] py-5 px-6"
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs sm:text-sm font-semibold tracking-wide text-slate-300">
          {['Python', 'Machine Learning', 'Data Science', 'PCA', 'Customer Analytics', 'Optimization'].map((item, idx) => (
            <React.Fragment key={item}>
              <span className="text-cyan-300/90">{item}</span>
              {idx < 5 && <span className="text-slate-600 hidden sm:inline">|</span>}
            </React.Fragment>
          ))}
        </div>
      </motion.section>

      {/* D. Interactive Scroll-Revealed Features Section */}
      <section id="features" className="py-20 px-6 relative">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5 }}
            className="text-center max-w-2xl mx-auto mb-14"
          >
            <span className="text-xs font-bold uppercase tracking-widest text-cyan-400">Core Capabilities</span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-white mt-2">
              Eight Integrated Intelligence Modules
            </h2>
            <p className="text-sm text-slate-400 mt-3">
              Click any card to inspect its underlying algorithm. Every module computes real metrics from your uploaded dataset.
            </p>
          </motion.div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              const isSelected = activeFeatureIdx === idx;
              return (
                <motion.div
                  key={feat.title}
                  initial={{ opacity: 0, y: 26 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.45, delay: idx * 0.06 }}
                  whileHover={{ y: -6, scale: 1.02 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setActiveFeatureIdx(isSelected ? null : idx)}
                  className={`glass-card rounded-2xl p-5 cursor-pointer transition-all ${
                    isSelected ? 'border-cyan-400/60 shadow-lg shadow-cyan-950/50' : 'hover:border-cyan-400/40'
                  }`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600/30 to-violet-600/30 border border-cyan-400/20 flex items-center justify-center text-cyan-300">
                      <Icon size={20} />
                    </div>
                    <span className="text-xs font-bold text-slate-500">0{idx + 1}</span>
                  </div>
                  <h3 className="text-sm font-bold text-white mb-2">{feat.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{feat.desc}</p>
                  <AnimatePresence>
                    {isSelected && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-3 pt-3 border-t border-white/10 text-[11px] font-semibold text-cyan-300"
                      >
                        Engine: {feat.tech}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Scroll-Driven 3D E-Commerce Models Showcase */}
      <Ecommerce3DShowcase />

      {/* E. Interactive Scroll-Animated "How It Works" Pipeline */}
      <section id="how-it-works" className="py-20 px-6 bg-white/[0.02] border-y border-white/10">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5 }}
            className="text-center max-w-2xl mx-auto mb-12"
          >
            <span className="text-xs font-bold uppercase tracking-widest text-violet-400">Interactive End-to-End Pipeline</span>
            <h2 className="text-3xl font-extrabold text-white mt-2">How CommerceIQ Works</h2>
            <p className="text-xs text-slate-400 mt-2">Click any stage below to step through the data-science pipeline.</p>
          </motion.div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 mb-8">
            {PIPELINE_STEPS.map((step, i) => {
              const active = i === activePipelineIdx;
              return (
                <React.Fragment key={step.name}>
                  <motion.button
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.35, delay: i * 0.04 }}
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setActivePipelineIdx(i)}
                    className={`px-3.5 py-2.5 rounded-xl flex items-center gap-2 border text-left transition-all ${
                      active
                        ? 'bg-gradient-to-r from-blue-600/40 to-violet-600/40 border-cyan-400 text-white shadow-lg shadow-blue-950/50'
                        : 'glass-card border-indigo-400/20 text-slate-300 hover:border-cyan-400/40'
                    }`}
                  >
                    <span className={`w-5 h-5 rounded-full text-[10.5px] font-bold flex items-center justify-center ${
                      active ? 'bg-cyan-400 text-slate-950' : 'bg-blue-600/60 text-white'
                    }`}>
                      {i + 1}
                    </span>
                    <span className="text-xs font-semibold">{step.name}</span>
                  </motion.button>
                  {i < PIPELINE_STEPS.length - 1 && <ArrowRight size={14} className="text-cyan-400/70 shrink-0" />}
                </React.Fragment>
              );
            })}
          </div>

          {/* Animated Step Inspector */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeStep.name}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
              className="max-w-3xl mx-auto glass-card rounded-2xl p-6 border border-cyan-400/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                  Stage {activePipelineIdx + 1} · {activeStep.engine}
                </div>
                <h3 className="text-lg font-extrabold text-white mt-1">{activeStep.name}</h3>
                <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">{activeStep.detail}</p>
              </div>
              <button
                onClick={() => setActivePipelineIdx((prev) => (prev + 1) % PIPELINE_STEPS.length)}
                className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-xs font-bold hover:bg-cyan-500/25"
              >
                Next Stage <ArrowRight size={13} />
              </button>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* F. Interactive Product Preview Section */}
      <section id="preview" className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className="glass-card rounded-2xl p-6 sm:p-8 border border-indigo-400/25"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-cyan-400">Interactive Workspace Preview</span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
                  Explore Modules Before Launching
                </h2>
              </div>
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={onExploreDemo}
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110"
              >
                Open Live Workspace
              </motion.button>
            </div>

            {/* Interactive Animated Tab Pills */}
            <div className="flex flex-wrap gap-2 mb-6">
              {PREVIEW_TABS.map((t) => {
                const isActive = t.id === activePreviewId;
                return (
                  <button
                    key={t.id}
                    onClick={() => setActivePreviewId(t.id)}
                    className={`relative px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                      isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="preview-pill"
                        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                        className="absolute inset-0 rounded-lg bg-indigo-600/80 border border-cyan-400/40 -z-0"
                      />
                    )}
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activePreview.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="grid lg:grid-cols-12 gap-6 items-center bg-[#0b1026] border border-white/10 rounded-xl p-5"
              >
                <div className="lg:col-span-7 space-y-3">
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                    {activePreview.badge}
                  </span>
                  <h3 className="text-xl font-extrabold text-white">{activePreview.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{activePreview.desc}</p>
                  <div className="grid grid-cols-3 gap-3 pt-2">
                    {activePreview.stats.map((s) => (
                      <div key={s.k} className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                        <div className="text-[10px] text-slate-400">{s.k}</div>
                        <div className="text-xs font-bold text-cyan-300 mt-0.5">{s.v}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-xl bg-white/[0.03] border border-white/10 p-4">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-3">
                    <span>Simulated Module Visual</span>
                    <BarChart3 size={14} className="text-cyan-400" />
                  </div>
                  <div className="flex items-end gap-2.5 h-32">
                    {activePreview.bars.map((val, idx) => (
                      <motion.div
                        key={`${activePreview.id}-${idx}`}
                        initial={{ height: 10 }}
                        animate={{ height: `${val}%` }}
                        transition={{ duration: 0.45, delay: idx * 0.05 }}
                        className="flex-1 rounded-t-md bg-gradient-to-t from-indigo-600 via-cyan-500 to-violet-400"
                      />
                    ))}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </div>
      </section>

      {/* G. Technology Section */}
      <section id="technology" className="py-16 px-6 bg-white/[0.02] border-t border-white/10">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
            className="text-center max-w-xl mx-auto mb-12"
          >
            <span className="text-xs font-bold uppercase tracking-widest text-cyan-400">Architecture Stack</span>
            <h2 className="text-3xl font-extrabold text-white mt-2">Powered by Proven Open-Source Tech</h2>
          </motion.div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {TECH_STACK.map((t, idx) => {
              const Icon = t.icon;
              return (
                <motion.div
                  key={t.name}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.4, delay: idx * 0.05 }}
                  whileHover={{ y: -4 }}
                  className="glass-card rounded-xl p-4 flex items-center gap-4 hover:border-cyan-400/35 transition-colors"
                >
                  <div className="w-10 h-10 rounded-lg bg-indigo-500/20 text-cyan-300 flex items-center justify-center shrink-0">
                    <Icon size={19} />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">{t.name}</div>
                    <div className="text-xs text-slate-400">{t.role}</div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* H. Final CTA + About */}
      <section id="about" className="py-20 px-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.5 }}
          className="max-w-4xl mx-auto text-center glass-card rounded-3xl p-10 sm:p-14 border border-cyan-400/25 relative overflow-hidden"
        >
          <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-cyan-500/15 blur-3xl" />
          <h2 className="text-3xl sm:text-4xl font-black text-white relative z-10">
            Your Customer Data Has More to Tell.
          </h2>
          <p className="text-slate-300 text-base mt-3 max-w-xl mx-auto relative z-10">
            Start transforming transactions into intelligent business decisions.
          </p>
          <div className="mt-7 flex justify-center gap-4 flex-wrap relative z-10">
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={onGetStarted}
              className="px-7 py-3.5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:brightness-110 shadow-xl shadow-indigo-500/30"
            >
              Launch CommerceIQ
            </motion.button>
          </div>
        </motion.div>
      </section>

      {/* I. Footer */}
      <footer className="border-t border-white/10 bg-[#040612] py-12 px-6 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <Logo size={30} lightText />
            <p className="leading-relaxed">
              AI-powered E-Commerce Customer Intelligence and Personalized Discount Optimization Platform.
            </p>
          </div>
          <div>
            <div className="font-bold text-slate-200 mb-3">Navigation</div>
            <ul className="space-y-2">
              <li><a href="#home" className="hover:text-cyan-400">Home</a></li>
              <li><a href="#features" className="hover:text-cyan-400">Features</a></li>
              <li><a href="#how-it-works" className="hover:text-cyan-400">How It Works</a></li>
              <li><a href="#preview" className="hover:text-cyan-400">Preview</a></li>
              <li><a href="#technology" className="hover:text-cyan-400">Technology</a></li>
            </ul>
          </div>
          <div>
            <div className="font-bold text-slate-200 mb-3">Modules</div>
            <ul className="space-y-2">
              <li>CLV Prediction (90/180/270d)</li>
              <li>4-Level Duplicate Detection</li>
              <li>TF-IDF + PCA Pattern Analysis</li>
              <li>Budget Discount Optimizer</li>
            </ul>
          </div>
          <div>
            <div className="font-bold text-slate-200 mb-3">Academic Project Info</div>
            <p className="leading-relaxed">
              Built with React, TypeScript, FastAPI, Scikit-Learn, SciPy &amp; SQLite for transparent,
              reproducible customer intelligence research.
            </p>
          </div>
        </div>
        <div className="max-w-7xl mx-auto mt-10 pt-6 border-t border-white/10 flex flex-wrap justify-between gap-2 text-[11px] text-slate-500">
          <span>&copy; {new Date().getFullYear()} CommerceIQ. Academic Engineering Project.</span>
          <span>Local PBKDF2-SHA256 Authentication &amp; Per-User Dataset Isolation</span>
        </div>
      </footer>
    </div>
  );
}
