import { useEffect, useRef, useState } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { 
  Satellite, 
  AlertTriangle, 
  Loader2, 
  RotateCcw, 
  X, 
  Crosshair, 
  Radio, 
  ShieldAlert, 
  ExternalLink,
  Layers,
  Compass,
  Globe
} from "lucide-react";
import * as THREE from "three";
import { EarthDayNightShader } from "@/lib/EarthShader";
import { getSubsolarCoordinates } from "@/lib/solar";

export type ObjectItemMeta = {
  id: number;
  name: string;
  type: 'satellite' | 'debris';
  altKm: number;
  speedKmS: number;
  x: number;
  y: number;
  z: number;
};

export type PositionData = {
  satellites: number[];
  debris: number[];
  satMeta?: ObjectItemMeta[];
  debMeta?: ObjectItemMeta[];
  satCount: number;
  debCount: number;
  computedAt: string;
};

interface HoverInfo {
  meta: ObjectItemMeta;
  screenX: number;
  screenY: number;
}

function OrbitalScene({
  data,
  selectedObject,
  onSelectObject,
  showSatellites,
  showDebris,
  showRings,
  focusTrigger,
  onResetView,
}: {
  data: PositionData;
  selectedObject: ObjectItemMeta | null;
  onSelectObject: (obj: ObjectItemMeta | null) => void;
  showSatellites: boolean;
  showDebris: boolean;
  showRings: boolean;
  focusTrigger: number;
  onResetView?: () => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  // Persistent camera targets so it never snaps back
  const targetCenterRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const targetRadiusRef = useRef<number>(4.2);

  // When selectedObject or focusTrigger changes, smoothly center and zoom on the object
  useEffect(() => {
    if (selectedObject) {
      targetCenterRef.current.set(selectedObject.x, selectedObject.y, selectedObject.z);
      targetRadiusRef.current = 0.85; // Stay zoomed into the clicked object
    } else {
      targetCenterRef.current.set(0, 0, 0);
      targetRadiusRef.current = 4.2;
    }
  }, [focusTrigger, selectedObject]);

  useEffect(() => {
    if (!mountRef.current) return;
    const el = mountRef.current;

    // Guaranteed nonzero dimensions
    const width = el.clientWidth || window.innerWidth;
    const height = el.clientHeight || (window.innerHeight - 120);

    // Scene & Camera setup
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.01, 500);

    const currentCenter = new THREE.Vector3().copy(targetCenterRef.current);
    let phi = Math.PI / 3;
    let theta = 0.6;
    let radius = targetRadiusRef.current;

    camera.position.set(
      currentCenter.x + radius * Math.sin(phi) * Math.sin(theta),
      currentCenter.y + radius * Math.cos(phi),
      currentCenter.z + radius * Math.sin(phi) * Math.cos(theta)
    );
    camera.lookAt(currentCenter);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x02050e, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    el.appendChild(renderer.domElement);

    // Deep space background stars
    const starGeo = new THREE.BufferGeometry();
    const starArr = new Float32Array(6000 * 3);
    for (let i = 0; i < 6000; i++) {
      const r = 90 + Math.random() * 120;
      const t = Math.random() * Math.PI * 2;
      const p = Math.acos(2 * Math.random() - 1);
      starArr[i * 3] = r * Math.sin(p) * Math.cos(t);
      starArr[i * 3 + 1] = r * Math.cos(p);
      starArr[i * 3 + 2] = r * Math.sin(p) * Math.sin(t);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starArr, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.65 })));

    // Earth Group with realistic 23.44° axial tilt
    const AXIAL_TILT = (23.44 * Math.PI) / 180;
    const earthGroup = new THREE.Group();
    earthGroup.rotation.z = -AXIAL_TILT * 0.45;
    scene.add(earthGroup);

    // High-Resolution NASA Textures from SpaceTech
    const textureLoader = new THREE.TextureLoader();
    const dayMap = textureLoader.load('/textures/earth_day.jpg', () => { earthMaterial.needsUpdate = true; });
    const nightMap = textureLoader.load('/textures/earth_night.jpg', () => { earthMaterial.needsUpdate = true; });
    const specularMap = textureLoader.load('/textures/earth_specular.jpg', () => { earthMaterial.needsUpdate = true; });
    const normalMap = textureLoader.load('/textures/earth_normal.jpg', () => { earthMaterial.needsUpdate = true; });
    const cloudsMap = textureLoader.load('/textures/earth_clouds.jpg', () => { cloudsMaterial.needsUpdate = true; });

    [dayMap, nightMap, specularMap, normalMap, cloudsMap].forEach((tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
    });

    // 1. Base Earth with Custom Day/Night Shader Material
    const initialSolar = getSubsolarCoordinates(new Date());
    const earthGeo = new THREE.SphereGeometry(1, 128, 128);
    const earthMaterial = new THREE.ShaderMaterial({
      uniforms: {
        dayTexture: { value: dayMap },
        nightTexture: { value: nightMap },
        specularTexture: { value: specularMap },
        normalTexture: { value: normalMap },
        sunDirection: { value: initialSolar.sunVector.clone().normalize() },
        sunColor: { value: new THREE.Color(0xfffdf5) },
      },
      vertexShader: EarthDayNightShader.vertexShader,
      fragmentShader: EarthDayNightShader.fragmentShader,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMaterial);
    earthGroup.add(earthMesh);

    // 2. Atmospheric Cloud Cover Layer
    const cloudsGeo = new THREE.SphereGeometry(1.008, 96, 96);
    const cloudsMaterial = new THREE.MeshStandardMaterial({
      map: cloudsMap,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMaterial);
    earthGroup.add(cloudsMesh);

    // 3. Luminous Rayleigh Outer Atmosphere Shell
    const atmGeo = new THREE.SphereGeometry(1.025, 64, 64);
    const atmMaterial = new THREE.MeshBasicMaterial({
      color: 0x00a8ff,
      transparent: true,
      opacity: 0.07,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
    });
    const atmMesh = new THREE.Mesh(atmGeo, atmMaterial);
    earthGroup.add(atmMesh);

    // 4. Inner Atmospheric Horizon Rim
    const innerRimGeo = new THREE.SphereGeometry(1.012, 64, 64);
    const innerRimMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.05,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
    });
    earthGroup.add(new THREE.Mesh(innerRimGeo, innerRimMat));

    // Solar Directional Lighting
    scene.add(new THREE.AmbientLight(0x061122, 0.45));
    const sunLight = new THREE.DirectionalLight(0xfffaf0, 2.8);
    const initSunDir = initialSolar.sunVector.clone().normalize();
    sunLight.position.copy(initSunDir.clone().multiplyScalar(25));
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0x0a1e3a, 0.35);
    fillLight.position.copy(initSunDir.clone().negate().multiplyScalar(20));
    scene.add(fillLight);

    // Reference Orbit Shell Rings
    const ringsGroup = new THREE.Group();
    const ringConfigs = [
      { r: 1.32, color: 0x06b6d4, opacity: 0.22 },  // LEO (~2000 km)
      { r: 2.15, color: 0x8b5cf6, opacity: 0.2 },   // MEO (~7000 km)
      { r: 6.62, color: 0xf59e0b, opacity: 0.18 },  // GEO (~35786 km)
    ];
    ringConfigs.forEach(({ r, color, opacity }) => {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.004, 2, 240),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity })
      );
      rMesh.rotation.x = Math.PI / 2;
      ringsGroup.add(rMesh);
    });
    ringsGroup.visible = showRings;
    scene.add(ringsGroup);

    // Satellites Point Cloud (Cyan)
    let satPoints: THREE.Points | null = null;
    if (data.satellites.length > 0) {
      const satGeo = new THREE.BufferGeometry();
      satGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(data.satellites), 3));
      satPoints = new THREE.Points(satGeo, new THREE.PointsMaterial({
        color: 0x00ffcc,
        size: 0.032,
        transparent: true,
        opacity: 0.95,
        sizeAttenuation: true,
      }));
      satPoints.visible = showSatellites;
      scene.add(satPoints);
    }

    // Debris Point Cloud (Red-Orange)
    let debPoints: THREE.Points | null = null;
    if (data.debris.length > 0) {
      const debGeo = new THREE.BufferGeometry();
      debGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(data.debris), 3));
      debPoints = new THREE.Points(debGeo, new THREE.PointsMaterial({
        color: 0xff3b30,
        size: 0.022,
        transparent: true,
        opacity: 0.85,
        sizeAttenuation: true,
      }));
      debPoints.visible = showDebris;
      scene.add(debPoints);
    }

    // Interactive Selection Marker (Holographic Pulsing Ring)
    const selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.04, 0.065, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffff00,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    selectionRing.visible = false;
    scene.add(selectionRing);

    // Selected Object Predicted Circular Orbit Trail
    const orbitTrailGeo = new THREE.BufferGeometry();
    const orbitTrailMat = new THREE.LineBasicMaterial({
      color: 0x00ffff,
      transparent: true,
      opacity: 0.6,
    });
    const orbitTrailLine = new THREE.LineLoop(orbitTrailGeo, orbitTrailMat);
    orbitTrailLine.visible = false;
    scene.add(orbitTrailLine);

    // Raycaster for Hover & Click Interaction
    const raycaster = new THREE.Raycaster();
    raycaster.params.Points.threshold = 0.065;

    // Mouse / Touch Controls
    let isDragging = false;
    let prevX = 0, prevY = 0;
    let clickStartX = 0, clickStartY = 0;

    const onMouseDown = (e: MouseEvent) => {
      isDragging = true;
      clickStartX = e.clientX;
      clickStartY = e.clientY;
      prevX = e.clientX;
      prevY = e.clientY;
      el.style.cursor = 'grabbing';
    };

    const onMouseUp = (e: MouseEvent) => {
      isDragging = false;
      el.style.cursor = 'grab';

      const dist = Math.hypot(e.clientX - clickStartX, e.clientY - clickStartY);
      if (dist < 6) {
        // Direct click
        const rect = el.getBoundingClientRect();
        const mx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const my = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(new THREE.Vector2(mx, my), camera);

        const clickableTargets: THREE.Points[] = [];
        if (satPoints && satPoints.visible) clickableTargets.push(satPoints);
        if (debPoints && debPoints.visible) clickableTargets.push(debPoints);

        const intersects = raycaster.intersectObjects(clickableTargets);
        if (intersects.length > 0) {
          const hit = intersects[0];
          const isSat = hit.object === satPoints;
          const metaList = isSat ? data.satMeta : data.debMeta;
          if (metaList && hit.index !== undefined && metaList[hit.index]) {
            onSelectObject(metaList[hit.index]);
          }
        }
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        theta -= (e.clientX - prevX) * 0.005;
        phi = Math.max(0.05, Math.min(Math.PI - 0.05, phi + (e.clientY - prevY) * 0.005));
        prevX = e.clientX;
        prevY = e.clientY;
        setHoverInfo(null);
      } else {
        // Raycast for hover detection
        const rect = el.getBoundingClientRect();
        const mx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const my = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(new THREE.Vector2(mx, my), camera);

        const targets: THREE.Points[] = [];
        if (satPoints && satPoints.visible) targets.push(satPoints);
        if (debPoints && debPoints.visible) targets.push(debPoints);

        const intersects = raycaster.intersectObjects(targets);
        if (intersects.length > 0) {
          const hit = intersects[0];
          const isSat = hit.object === satPoints;
          const metaList = isSat ? data.satMeta : data.debMeta;
          if (metaList && hit.index !== undefined && metaList[hit.index]) {
            el.style.cursor = 'pointer';
            setHoverInfo({
              meta: metaList[hit.index],
              screenX: e.clientX,
              screenY: e.clientY,
            });
            return;
          }
        }
        el.style.cursor = 'grab';
        setHoverInfo(null);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Zoom closer or further from the target center
      targetRadiusRef.current = Math.max(0.25, Math.min(25, targetRadiusRef.current + e.deltaY * 0.0035));
    };

    el.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    el.addEventListener('wheel', onWheel, { passive: false });

    // Handle Resize smoothly via ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    resizeObserver.observe(el);

    // Animation Render Loop
    let frameId = 0;
    let pulseAngle = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);

      // 1. Dynamic astronomical Solar Light update
      const now = new Date();
      const solar = getSubsolarCoordinates(now);
      const sunDir = solar.sunVector.clone().normalize();
      earthMaterial.uniforms.sunDirection.value.copy(sunDir);
      sunLight.position.copy(sunDir.clone().multiplyScalar(25));

      // 2. Earth rotation & Clouds drift
      earthMesh.rotation.y += 0.0006;
      cloudsMesh.rotation.y += 0.0009;

      // 3. Selection marker animation
      if (selectedObject) {
        selectionRing.visible = true;
        selectionRing.position.set(selectedObject.x, selectedObject.y, selectedObject.z);
        selectionRing.lookAt(camera.position);

        pulseAngle += 0.08;
        const scale = 1 + Math.sin(pulseAngle) * 0.2;
        selectionRing.scale.set(scale, scale, scale);
        (selectionRing.material as THREE.MeshBasicMaterial).color.set(
          selectedObject.type === 'satellite' ? 0x00ffff : 0xff4444
        );

        // Draw predicted orbit ring around earth
        orbitTrailLine.visible = true;
        const rOrbit = Math.sqrt(selectedObject.x ** 2 + selectedObject.y ** 2 + selectedObject.z ** 2);
        const pts: THREE.Vector3[] = [];
        const segs = 64;
        const posVec = new THREE.Vector3(selectedObject.x, selectedObject.y, selectedObject.z).normalize();
        const refVec = new THREE.Vector3(0, 1, 0);
        let norm = new THREE.Vector3().crossVectors(posVec, refVec).normalize();
        if (norm.lengthSq() < 0.001) norm.set(1, 0, 0);
        const u = new THREE.Vector3().crossVectors(norm, posVec).normalize();
        
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const p = posVec.clone().multiplyScalar(Math.cos(a) * rOrbit).add(u.clone().multiplyScalar(Math.sin(a) * rOrbit));
          pts.push(p);
        }
        orbitTrailGeo.setFromPoints(pts);
        (orbitTrailLine.material as THREE.LineBasicMaterial).color.set(
          selectedObject.type === 'satellite' ? 0x00ffcc : 0xff5533
        );
      } else {
        selectionRing.visible = false;
        orbitTrailLine.visible = false;
      }

      // 4. Smooth camera focus and zoom (permanently locked on target, never snaps back)
      currentCenter.lerp(targetCenterRef.current, 0.06);
      radius += (targetRadiusRef.current - radius) * 0.06;

      camera.position.set(
        currentCenter.x + radius * Math.sin(phi) * Math.sin(theta),
        currentCenter.y + radius * Math.cos(phi),
        currentCenter.z + radius * Math.sin(phi) * Math.cos(theta)
      );
      camera.lookAt(currentCenter);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      el.removeEventListener('wheel', onWheel);
      renderer.dispose();
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
    };
  }, [data]);

  return (
    <div className="w-full h-full relative">
      <div
        ref={mountRef}
        className="w-full h-full absolute inset-0"
        style={{ cursor: 'grab' }}
      />

      {/* Floating Hover Tooltip */}
      {hoverInfo && (
        <div
          className="fixed pointer-events-none z-50 transform -translate-x-1/2 -translate-y-full mb-3 px-3 py-1.5 rounded-lg bg-black/85 backdrop-blur-md border border-white/15 shadow-2xl text-xs flex flex-col items-center gap-0.5"
          style={{ left: hoverInfo.screenX, top: hoverInfo.screenY }}
        >
          <div className="flex items-center gap-1.5 font-semibold text-white">
            <span
              className={`w-2 h-2 rounded-full ${
                hoverInfo.meta.type === 'satellite' ? 'bg-cyan-400' : 'bg-red-500'
              }`}
            />
            {hoverInfo.meta.name}
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            Alt: {hoverInfo.meta.altKm} km • {hoverInfo.meta.speedKmS} km/s
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrbitalView() {
  const [selectedObject, setSelectedObject] = useState<ObjectItemMeta | null>(null);
  const [showSatellites, setShowSatellites] = useState(true);
  const [showDebris, setShowDebris] = useState(true);
  const [showRings, setShowRings] = useState(true);
  const [focusTrigger, setFocusTrigger] = useState(0);

  const { data, isLoading, isError } = useQuery<PositionData>({
    queryKey: ['/api/objects/positions'],
    staleTime: 60000,
  });

  const handleResetView = () => {
    setSelectedObject(null);
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#02050e] text-white flex flex-col select-none">
      <Navbar />

      <div className="flex-1 flex flex-col min-h-0 relative pt-16">
        {/* Top Control Bar */}
        <div className="relative z-10 border-b border-white/8 bg-black/70 backdrop-blur-xl px-6 py-2.5 flex items-center justify-between shrink-0">
          <div>
            <h1 className="font-display text-base md:text-lg font-bold text-white flex items-center gap-2">
              <span>3D Orbital Visualization</span>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                SpaceTech Earth
              </span>
            </h1>
            <p className="text-xs text-slate-400 mt-0.5 hidden sm:block">
              Click any satellite or debris to inspect & lock camera • Drag to orbit • Scroll to zoom
            </p>
          </div>

          <div className="flex items-center gap-2.5 md:gap-4 text-sm">
            {/* Reset Camera View Button */}
            <button
              onClick={handleResetView}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-white/10 hover:border-cyan-500/40 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300 hover:text-white transition-all cursor-pointer shadow-sm"
              title="Reset view to whole Earth"
            >
              <RotateCcw className="w-3 h-3 text-cyan-400" />
              <span>Reset View</span>
            </button>

            {/* Filter Toggle: Satellites */}
            <button
              onClick={() => setShowSatellites(!showSatellites)}
              className={`flex items-center gap-2 px-3 py-1 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                showSatellites
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                  : 'bg-white/5 border-white/10 text-slate-500 line-through'
              }`}
            >
              <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(0,255,200,0.8)]" />
              <span>{data?.satCount ?? '–'} Satellites</span>
            </button>

            {/* Filter Toggle: Debris */}
            <button
              onClick={() => setShowDebris(!showDebris)}
              className={`flex items-center gap-2 px-3 py-1 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                showDebris
                  ? 'bg-red-500/15 border-red-500/40 text-red-300'
                  : 'bg-white/5 border-white/10 text-slate-500 line-through'
              }`}
            >
              <div className="w-2.5 h-2.5 rounded-full bg-red-500 shadow-[0_0_8px_rgba(255,50,50,0.8)]" />
              <span>{data?.debCount ?? '–'} Debris</span>
            </button>

            {/* Orbit Shells Toggle */}
            <button
              onClick={() => setShowRings(!showRings)}
              title="Toggle Reference Orbit Shells"
              className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition-all cursor-pointer ${
                showRings
                  ? 'bg-violet-500/20 border-violet-500/40 text-violet-300'
                  : 'bg-white/5 border-white/10 text-slate-500'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Shells</span>
            </button>
          </div>
        </div>

        {/* 3D Viewport Area */}
        <div className="flex-1 relative w-full h-full min-h-0 overflow-hidden">
          {isLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#02050e] z-30 gap-6">
              <div className="relative w-24 h-24">
                <div className="absolute inset-0 rounded-full border border-cyan-500/20 animate-ping" style={{ animationDuration: '2s' }} />
                <div className="absolute inset-2 rounded-full border border-cyan-500/40 animate-spin" style={{ animationDuration: '3s' }} />
                <Loader2 className="absolute inset-0 m-auto w-8 h-8 text-cyan-400 animate-spin" />
              </div>
              <div className="text-center">
                <p className="text-cyan-400 font-mono text-xs tracking-[0.2em] animate-pulse">GENERATING ORBITAL SCENE</p>
                <p className="text-slate-500 text-xs mt-1.5">Loading photorealistic Earth & SGP4 orbits...</p>
              </div>
            </div>
          )}

          {isError && (
            <div className="absolute inset-0 flex items-center justify-center z-30">
              <div className="text-center bg-black/80 border border-red-500/30 rounded-2xl p-8 max-w-md mx-4">
                <AlertTriangle className="w-10 h-10 text-red-400 mx-auto mb-3" />
                <p className="text-white font-bold text-base">Failed to load orbital data</p>
                <p className="text-slate-400 text-xs mt-1.5">Could not fetch space object positions.</p>
              </div>
            </div>
          )}

          {data && (
            <OrbitalScene
              data={data}
              selectedObject={selectedObject}
              onSelectObject={setSelectedObject}
              showSatellites={showSatellites}
              showDebris={showDebris}
              showRings={showRings}
              focusTrigger={focusTrigger}
              onResetView={handleResetView}
            />
          )}

          {/* Orbit Shell Legend (Bottom Left) */}
          <div className="absolute bottom-5 left-5 bg-black/80 backdrop-blur-md border border-white/10 rounded-xl p-3.5 text-xs space-y-1.5 pointer-events-none z-10 shadow-xl">
            <div className="text-[10px] font-bold tracking-widest text-slate-400 uppercase mb-2 flex items-center gap-1.5">
              <Compass className="w-3 h-3 text-cyan-400" />
              Orbit Regimes
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-5 h-0.5 bg-cyan-400 rounded-full" />
              <span className="text-slate-300 font-mono text-[11px]">LEO ~400–2,000 km</span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-5 h-0.5 bg-violet-400 rounded-full" />
              <span className="text-slate-300 font-mono text-[11px]">MEO ~2,000–35,000 km</span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-5 h-0.5 bg-amber-400 rounded-full" />
              <span className="text-slate-300 font-mono text-[11px]">GEO ~35,786 km</span>
            </div>
          </div>

          {/* Interactive Selected Object Detail Drawer (Right Side) */}
          {selectedObject && (
            <div className="absolute top-4 right-4 z-20 w-80 max-w-[calc(100vw-2rem)] bg-black/90 backdrop-blur-xl border border-white/15 rounded-2xl p-5 shadow-2xl animate-in fade-in slide-in-from-right-4 duration-200">
              {/* Header */}
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider uppercase mb-1.5 border ${
                      selectedObject.type === 'satellite'
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                        : 'bg-red-500/20 text-red-300 border-red-500/40'
                    }`}
                  >
                    {selectedObject.type === 'satellite' ? <Satellite className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
                    {selectedObject.type === 'satellite' ? 'Active Satellite' : 'Space Debris'}
                  </span>
                  <h3 className="font-bold text-white text-base leading-tight break-words">
                    {selectedObject.name}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                    Catalog ID: #{selectedObject.id}
                  </p>
                </div>

                <button
                  onClick={() => setSelectedObject(null)}
                  className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-2 gap-2 my-3 text-xs">
                <div className="bg-white/5 border border-white/8 rounded-xl p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-0.5">Altitude</div>
                  <div className="font-mono text-sm font-bold text-white">
                    {selectedObject.altKm.toLocaleString()} <span className="text-[10px] text-slate-400">km</span>
                  </div>
                </div>

                <div className="bg-white/5 border border-white/8 rounded-xl p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-0.5">Velocity</div>
                  <div className="font-mono text-sm font-bold text-cyan-300">
                    {selectedObject.speedKmS} <span className="text-[10px] text-slate-400">km/s</span>
                  </div>
                </div>

                <div className="bg-white/5 border border-white/8 rounded-xl p-2.5 col-span-2">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-0.5">3D Orbit Position</div>
                  <div className="font-mono text-[11px] text-slate-300">
                    X: {selectedObject.x.toFixed(2)}, Y: {selectedObject.y.toFixed(2)}, Z: {selectedObject.z.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => setFocusTrigger((prev) => prev + 1)}
                  className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold border border-white/10 transition-colors cursor-pointer active:scale-95"
                >
                  <Crosshair className="w-3.5 h-3.5 text-cyan-400" />
                  Center & Zoom Closer
                </button>

                <button
                  type="button"
                  onClick={handleResetView}
                  className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-medium border border-white/8 transition-colors cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-slate-400" />
                  Reset to Full Earth View
                </button>

                {selectedObject.type === 'satellite' ? (
                  <Link href={`/predict/${selectedObject.id}`}>
                    <a className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black text-xs font-bold transition-all shadow-lg shadow-cyan-500/20 active:scale-95">
                      <Radio className="w-3.5 h-3.5" />
                      Run Conjunction Prediction
                      <ExternalLink className="w-3 h-3 ml-auto opacity-70" />
                    </a>
                  </Link>
                ) : (
                  <div className="text-center text-[11px] text-slate-400 py-1">
                    Tracked debris catalog piece
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
