import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Builds a stylized 3D E-Commerce Shopping Bag mesh group.
 */
export function create3DShoppingBag(): THREE.Group {
  const bag = new THREE.Group();

  const bodyGeo = new THREE.BoxGeometry(1.15, 1.32, 0.56);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.65,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  bag.add(body);

  // Glowing cyan trim on front face
  const trimGeo = new THREE.BoxGeometry(1.18, 0.1, 0.58);
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.7,
    roughness: 0.2,
    metalness: 0.8,
  });
  const trim = new THREE.Mesh(trimGeo, trimMat);
  trim.position.y = 0.42;
  bag.add(trim);

  // Dual arched handles
  const handleGeo = new THREE.TorusGeometry(0.28, 0.042, 14, 36, Math.PI);
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.5,
    roughness: 0.2,
    metalness: 0.85,
  });
  const hFront = new THREE.Mesh(handleGeo, handleMat);
  hFront.position.set(0, 0.66, 0.16);
  bag.add(hFront);

  const hBack = new THREE.Mesh(handleGeo, handleMat);
  hBack.position.set(0, 0.66, -0.16);
  bag.add(hBack);

  return bag;
}

/**
 * Builds a stylized 3D E-Commerce Parcel / Delivery Box.
 */
export function create3DParcelBox(): THREE.Group {
  const parcel = new THREE.Group();

  const boxGeo = new THREE.BoxGeometry(0.92, 0.82, 0.92);
  const boxMat = new THREE.MeshStandardMaterial({
    color: 0x4338ca,
    emissive: 0x312e81,
    emissiveIntensity: 0.35,
    roughness: 0.35,
    metalness: 0.55,
  });
  parcel.add(new THREE.Mesh(boxGeo, boxMat));

  // Crossed packing tape ribbons
  const tapeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.8,
  });
  const tape1 = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.84, 0.16), tapeMat);
  const tape2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.84, 0.94), tapeMat);
  parcel.add(tape1, tape2);

  return parcel;
}

/**
 * Builds a stylized 3D Discount / Loyalty Coin.
 */
export function create3DDiscountCoin(): THREE.Group {
  const coin = new THREE.Group();

  const discGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.12, 36);
  const discMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0891b2,
    emissiveIntensity: 0.5,
    roughness: 0.2,
    metalness: 0.85,
  });
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.rotation.x = Math.PI / 2;
  coin.add(disc);

  const rimGeo = new THREE.TorusGeometry(0.49, 0.035, 12, 36);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xa78bfa,
    emissive: 0x7c3aed,
    emissiveIntensity: 0.6,
    metalness: 0.9,
    roughness: 0.15,
  });
  coin.add(new THREE.Mesh(rimGeo, rimMat));

  return coin;
}

/**
 * Builds a 3D Rising Revenue Analytics Bar Chart.
 */
export function create3DAnalyticsBars(): THREE.Group {
  const bars = new THREE.Group();
  const heights = [0.42, 0.68, 0.96, 1.28];
  heights.forEach((h, i) => {
    const geo = new THREE.BoxGeometry(0.2, h, 0.2);
    const mat = new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? 0x38bdf8 : 0x8b5cf6,
      emissive: i % 2 === 0 ? 0x0284c7 : 0x6d28d9,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.75,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set((i - 1.5) * 0.28, h / 2 - 0.5, 0);
    bars.add(m);
  });
  return bars;
}

/**
 * Interactive 3D WebGL E-Commerce Diorama for the Hero section,
 * reacting to both pointer parallax and window scroll.
 */
export default function Hero3DScene() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const width = container.clientWidth || 600;
    const height = container.clientHeight || 520;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    camera.position.set(0, 0.25, 6.4);

    scene.add(new THREE.AmbientLight(0xcbd5e1, 1.0));
    const cyanLight = new THREE.PointLight(0x22d3ee, 3.6, 20);
    cyanLight.position.set(3.5, 3.5, 4.5);
    scene.add(cyanLight);

    const violetLight = new THREE.PointLight(0x8b5cf6, 3.0, 20);
    violetLight.position.set(-3.5, -2.5, 4);
    scene.add(violetLight);

    const stage = new THREE.Group();
    scene.add(stage);

    // Centerpiece: 3D Shopping Bag
    const bag = create3DShoppingBag();
    bag.position.set(0, 0.05, 0);
    stage.add(bag);

    // Orbiting E-Commerce Models
    const parcel = create3DParcelBox();
    parcel.scale.setScalar(0.68);
    parcel.position.set(-2.05, -0.55, 0.55);
    stage.add(parcel);

    const coin = create3DDiscountCoin();
    coin.scale.setScalar(0.82);
    coin.position.set(2.05, 0.85, 0.45);
    stage.add(coin);

    const bars = create3DAnalyticsBars();
    bars.scale.setScalar(0.85);
    bars.position.set(1.95, -0.85, -0.2);
    stage.add(bars);

    // Orbital ring around the e-commerce diorama
    const ringGeo = new THREE.TorusGeometry(2.35, 0.018, 16, 120);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.4 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI * 0.4;
    stage.add(ring);

    // Particle field
    const count = 180;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 9.5;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 6.5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 5.0;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pMat = new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.05, transparent: true, opacity: 0.65 });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    let mouseX = 0;
    let mouseY = 0;
    let scrollFactor = 0;

    const onPointer = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      mouseX = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
      mouseY = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
    };
    const onScroll = () => {
      scrollFactor = Math.min(1.5, window.scrollY / 600);
    };
    window.addEventListener('pointermove', onPointer);
    window.addEventListener('scroll', onScroll, { passive: true });

    const resizeObs = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 600;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObs.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      bag.rotation.y = Math.sin(t * 0.6) * 0.35 + scrollFactor * 1.1;
      bag.position.y = Math.sin(t * 1.1) * 0.1;

      parcel.rotation.y = t * 0.45 + scrollFactor * 0.9;
      parcel.rotation.x = Math.sin(t * 0.7) * 0.2;
      parcel.position.y = -0.55 + Math.cos(t * 1.2) * 0.12;

      coin.rotation.y = t * 1.2 + scrollFactor * 1.5;
      coin.position.y = 0.85 + Math.sin(t * 1.4) * 0.1;

      bars.rotation.y = -0.3 + Math.sin(t * 0.5) * 0.25;
      ring.rotation.z = t * 0.18 + scrollFactor * 0.6;
      particles.rotation.y = t * 0.04 + mouseX * 0.1;

      stage.rotation.y += (mouseX * 0.32 + scrollFactor * 0.35 - stage.rotation.y) * 0.05;
      stage.rotation.x += (mouseY * 0.18 - stage.rotation.x) * 0.05;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('scroll', onScroll);
      resizeObs.disconnect();
      renderer.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="w-full h-full pointer-events-none" aria-hidden="true" />;
}
