import React, { useEffect, useRef, useState } from 'react';
import { motion, useScroll } from 'framer-motion';
import * as THREE from 'three';
import { BarChart3, Package, Percent, ShoppingBag } from 'lucide-react';
import {
  create3DAnalyticsBars,
  create3DDiscountCoin,
  create3DParcelBox,
  create3DShoppingBag,
} from './Hero3DScene';

const STAGES = [
  {
    id: 0,
    icon: ShoppingBag,
    tag: '01 · Checkout & Basket Telemetry',
    title: '3D Shopping Bag & Order Capture',
    desc: 'Every transaction line item, SKU description, and basket quantity is ingested and validated across CSV and multi-sheet Excel workbooks.',
    cameraPos: new THREE.Vector3(-2.6, 0.5, 4.4),
    lookAt: new THREE.Vector3(-1.4, 0, 0),
  },
  {
    id: 1,
    icon: Package,
    tag: '02 · Fulfillment & Returns Isolation',
    title: '3D Parcel Flow & Data Cleaning',
    desc: 'Returns, cancelled invoices, and corrupted quantities are separated transparently from positive sales before any model trains.',
    cameraPos: new THREE.Vector3(2.5, 0.6, 4.4),
    lookAt: new THREE.Vector3(1.4, 0, 0),
  },
  {
    id: 2,
    icon: BarChart3,
    tag: '03 · CLV Forecasting Pillars',
    title: '3D Revenue Growth & Model Comparison',
    desc: 'Median Baseline, Random Forest, and HistGradientBoosting predict 90-, 180-, and 270-day future customer revenue without data leakage.',
    cameraPos: new THREE.Vector3(-2.2, -0.2, 4.3),
    lookAt: new THREE.Vector3(-1.2, -0.4, 0),
  },
  {
    id: 3,
    icon: Percent,
    tag: '04 · Margin-Safe Incentives',
    title: '3D Loyalty Coin & Budget Optimizer',
    desc: 'Constrained knapsack optimization allocates discounts across Champions, Loyalists, and At-Risk buyers within your exact budget cap.',
    cameraPos: new THREE.Vector3(2.2, -0.2, 4.3),
    lookAt: new THREE.Vector3(1.2, -0.3, 0),
  },
];

export default function Ecommerce3DShowcase() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const [activeStage, setActiveStage] = useState(0);
  const activeStageRef = useRef(0);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start center', 'end center'],
  });

  useEffect(() => {
    const unsub = scrollYProgress.on('change', (v) => {
      const idx = Math.min(3, Math.max(0, Math.floor(v * 4)));
      if (idx !== activeStageRef.current) {
        activeStageRef.current = idx;
        setActiveStage(idx);
      }
    });
    return () => unsub();
  }, [scrollYProgress]);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      return;
    }

    const w = host.clientWidth || 540;
    const h = host.clientHeight || 420;
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.copy(STAGES[0].cameraPos);

    scene.add(new THREE.AmbientLight(0xcbd5e1, 1.1));
    const l1 = new THREE.PointLight(0x22d3ee, 3.8, 25);
    l1.position.set(4, 4, 5);
    scene.add(l1);
    const l2 = new THREE.PointLight(0x8b5cf6, 3.2, 25);
    l2.position.set(-4, -3, 5);
    scene.add(l2);

    // Arrange 4 E-Commerce 3D models in a showcase gallery
    const bag = create3DShoppingBag();
    bag.position.set(-1.4, 0.35, 0);
    scene.add(bag);

    const parcel = create3DParcelBox();
    parcel.position.set(1.4, 0.35, 0);
    scene.add(parcel);

    const bars = create3DAnalyticsBars();
    bars.position.set(-1.2, -0.55, 0.4);
    scene.add(bars);

    const coin = create3DDiscountCoin();
    coin.position.set(1.2, -0.35, 0.4);
    scene.add(coin);

    const grid = new THREE.GridHelper(10, 18, 0x1e40af, 0x172554);
    grid.position.y = -1.35;
    scene.add(grid);

    const resizeObs = new ResizeObserver(() => {
      if (!host) return;
      const nw = host.clientWidth || 540;
      const nh = host.clientHeight || 420;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    resizeObs.observe(host);

    const currentLook = STAGES[0].lookAt.clone();
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const target = STAGES[activeStageRef.current];

      // Smooth scroll-driven camera fly-through
      camera.position.lerp(target.cameraPos, 0.06);
      currentLook.lerp(target.lookAt, 0.06);
      camera.lookAt(currentLook);

      bag.rotation.y = t * 0.5;
      parcel.rotation.y = -t * 0.45;
      bars.rotation.y = Math.sin(t * 0.7) * 0.4;
      coin.rotation.y = t * 1.1;

      // Subtle scale highlight on the active 3D model
      bag.scale.setScalar(THREE.MathUtils.lerp(bag.scale.x, activeStageRef.current === 0 ? 1.15 : 0.8, 0.08));
      parcel.scale.setScalar(THREE.MathUtils.lerp(parcel.scale.x, activeStageRef.current === 1 ? 1.15 : 0.8, 0.08));
      bars.scale.setScalar(THREE.MathUtils.lerp(bars.scale.x, activeStageRef.current === 2 ? 1.15 : 0.8, 0.08));
      coin.scale.setScalar(THREE.MathUtils.lerp(coin.scale.x, activeStageRef.current === 3 ? 1.2 : 0.82, 0.08));

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <section ref={sectionRef} id="ecommerce-3d" className="py-20 px-6 relative">
      <div className="max-w-7xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <span className="text-xs font-bold uppercase tracking-widest text-cyan-400">
            Scroll-Driven 3D E-Commerce Stage
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white mt-2">
            From Shopping Bag to Profitable Retention
          </h2>
          <p className="text-sm text-slate-400 mt-3">
            Scroll through or click any stage to fly the 3D WebGL camera across our e-commerce models.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Left: Scroll-triggered stage cards */}
          <div className="lg:col-span-5 space-y-4">
            {STAGES.map((s) => {
              const Icon = s.icon;
              const isActive = activeStage === s.id;
              return (
                <motion.button
                  key={s.id}
                  whileHover={{ x: 4 }}
                  onClick={() => {
                    activeStageRef.current = s.id;
                    setActiveStage(s.id);
                  }}
                  className={`w-full text-left p-5 rounded-2xl border transition-all ${
                    isActive
                      ? 'glass-card border-cyan-400/60 shadow-lg shadow-cyan-950/50'
                      : 'bg-white/[0.02] border-white/10 opacity-70 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                        isActive ? 'bg-cyan-500/20 text-cyan-300' : 'bg-white/5 text-slate-400'
                      }`}
                    >
                      <Icon size={18} />
                    </div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                      {s.tag}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white">{s.title}</h3>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{s.desc}</p>
                </motion.button>
              );
            })}
          </div>

          {/* Right: Sticky 3D WebGL Viewport */}
          <div className="lg:col-span-7 lg:sticky lg:top-24">
            <div className="glass-card rounded-3xl border border-cyan-400/25 p-4 overflow-hidden">
              <div className="flex items-center justify-between px-2 pb-3 border-b border-white/10">
                <span className="text-xs font-bold text-slate-200">
                  Interactive 3D E-Commerce Models — {STAGES[activeStage].title}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-cyan-300 border border-cyan-400/30">
                  WebGL 3D Stage
                </span>
              </div>
              <div ref={canvasHostRef} className="w-full h-[380px] sm:h-[430px]" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
