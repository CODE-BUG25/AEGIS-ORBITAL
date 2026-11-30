import { useEffect, useRef } from "react";
import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import { ArrowRight, Activity, Crosshair, ShieldAlert, Satellite, AlertTriangle, Globe, Search } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import * as THREE from "three";
import { EarthDayNightShader } from "@/lib/EarthShader";
import { getSubsolarCoordinates } from "@/lib/solar";

function EarthBackground() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mountRef.current) return;
    const el = mountRef.current;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return; // WebGL not supported — fallback CSS background is shown
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, el.clientWidth / el.clientHeight, 0.1, 1000);
    camera.position.z = 2.8;

    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    el.appendChild(renderer.domElement);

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

    // 1. Base Earth Surface with Day/Night Shader & City Lights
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
    const earth = new THREE.Mesh(earthGeo, earthMaterial);
    earthGroup.add(earth);

    // 2. Atmospheric Cloud Cover Layer
    const cloudsGeo = new THREE.SphereGeometry(1.008, 96, 96);
    const cloudsMaterial = new THREE.MeshStandardMaterial({
      map: cloudsMap,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMaterial);
    earthGroup.add(cloudsMesh);

    // 3. Luminous Rayleigh Atmosphere Shell
    const atmGeo = new THREE.SphereGeometry(1.025, 64, 64);
    const atmMat = new THREE.MeshBasicMaterial({
      color: 0x00a8ff,
      transparent: true,
      opacity: 0.065,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
    });
    const atmosphere = new THREE.Mesh(atmGeo, atmMat);
    earthGroup.add(atmosphere);

    // 4. Subtle Outer Glow
    const glowGeo = new THREE.SphereGeometry(1.06, 64, 64);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0x3399ff,
      transparent: true,
      opacity: 0.035,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
    });
    earthGroup.add(new THREE.Mesh(glowGeo, glowMat));

    // Orbit ring
    const ringGeo = new THREE.TorusGeometry(1.5, 0.003, 2, 200);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x00aaff, transparent: true, opacity: 0.25 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2.5;
    scene.add(ring);

    // Orbit ring 2
    const ring2Geo = new THREE.TorusGeometry(1.8, 0.002, 2, 200);
    const ring2Mat = new THREE.MeshBasicMaterial({ color: 0x7c3aed, transparent: true, opacity: 0.18 });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.x = Math.PI / 3;
    ring2.rotation.z = Math.PI / 6;
    scene.add(ring2);

    // Satellite dots
    const satCount = 80;
    const satGeo = new THREE.BufferGeometry();
    const satPos = new Float32Array(satCount * 3);
    const satAngles = Array.from({ length: satCount }, () => Math.random() * Math.PI * 2);
    const satRadii = Array.from({ length: satCount }, () => 1.3 + Math.random() * 0.6);
    const satIncs = Array.from({ length: satCount }, () => (Math.random() - 0.5) * Math.PI);
    const satSpeeds = Array.from({ length: satCount }, () => 0.002 + Math.random() * 0.003);
    
    for (let i = 0; i < satCount; i++) {
      satPos[i * 3] = satRadii[i] * Math.cos(satAngles[i]);
      satPos[i * 3 + 1] = satRadii[i] * Math.sin(satAngles[i]) * Math.sin(satIncs[i]);
      satPos[i * 3 + 2] = satRadii[i] * Math.sin(satAngles[i]) * Math.cos(satIncs[i]);
    }
    satGeo.setAttribute('position', new THREE.BufferAttribute(satPos, 3));
    const satMat = new THREE.PointsMaterial({ color: 0x00ffcc, size: 0.025, transparent: true, opacity: 0.9 });
    const satellites = new THREE.Points(satGeo, satMat);
    scene.add(satellites);

    // Stars
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(3000 * 3);
    for (let i = 0; i < 3000; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 200;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 200;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 200;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.1, transparent: true, opacity: 0.7 });
    scene.add(new THREE.Points(starGeo, starMat));

    // Lights
    const ambientLight = new THREE.AmbientLight(0x223344, 2);
    scene.add(ambientLight);
    const sunLight = new THREE.DirectionalLight(0xffffff, 2.5);
    sunLight.position.set(5, 3, 5);
    scene.add(sunLight);
    const blueLight = new THREE.PointLight(0x0088ff, 1.5, 10);
    blueLight.position.set(-3, 2, -1);
    scene.add(blueLight);

    let frameId: number;
    const animate = () => {
      frameId = requestAnimationFrame(animate);

      const now = new Date();
      const solar = getSubsolarCoordinates(now);
      earthMaterial.uniforms.sunDirection.value.copy(solar.sunVector.clone().normalize());

      earth.rotation.y += 0.0012;
      cloudsMesh.rotation.y += 0.0016;
      ring.rotation.z += 0.001;
      ring2.rotation.z -= 0.0007;

      const pos = satGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < satCount; i++) {
        satAngles[i] += satSpeeds[i];
        pos[i * 3] = satRadii[i] * Math.cos(satAngles[i]);
        pos[i * 3 + 1] = satRadii[i] * Math.sin(satAngles[i]) * Math.sin(satIncs[i]);
        pos[i * 3 + 2] = satRadii[i] * Math.sin(satAngles[i]) * Math.cos(satIncs[i]);
      }
      satGeo.attributes.position.needsUpdate = true;
      
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      if (el.contains(renderer.domElement)) {
        el.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className="absolute inset-0 z-0" style={{ pointerEvents: 'none' }} />;
}

function StatCard({ label, value, sub, icon: Icon, color, delay }: {
  label: string; value: string; sub?: string; icon: any; color: string; delay: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay }}
      className="relative bg-black/40 backdrop-blur-md border border-white/10 rounded-2xl p-6 overflow-hidden group hover:border-cyan-500/30 transition-all hover:-translate-y-1"
    >
      <div className={`absolute -right-4 -top-4 w-24 h-24 ${color} opacity-10 rounded-full blur-2xl group-hover:opacity-20 transition-opacity`} />
      <div className={`w-10 h-10 rounded-xl ${color} bg-opacity-20 flex items-center justify-center mb-4 border border-white/10`}>
        <Icon className={`w-5 h-5 text-white`} />
      </div>
      <div className={`text-3xl font-bold font-display text-white mb-1`}>{value}</div>
      <div className="text-sm font-medium text-slate-300">{label}</div>
      {sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}
    </motion.div>
  );
}

export default function Home() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen bg-[#020b18] text-white overflow-hidden">
      <Navbar />

      {/* Hero with 3D Earth */}
      <section className="relative min-h-screen flex items-center">
        <EarthBackground />

        {/* Left-aligned content */}
        <div className="relative z-30 container mx-auto px-6 pt-20">
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-xs text-cyan-400 font-medium tracking-wider uppercase mb-8"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              Live Tracking — 16,949 Objects
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="font-display text-5xl md:text-7xl font-bold leading-tight mb-6"
            >
              Space Traffic
              <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500">
                Command Center
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="text-slate-400 text-lg leading-relaxed mb-10 max-w-xl"
            >
              Real-time orbital collision prediction using SGP4 propagation across 
              16,949 tracked objects — active satellites and debris fields.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="flex flex-wrap gap-4 relative z-40"
            >
              <button
                type="button"
                onClick={() => setLocation("/satellites")}
                className="cursor-pointer group flex items-center gap-2 px-7 py-3.5 bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-black font-bold rounded-xl transition-all shadow-[0_0_25px_rgba(6,182,212,0.4)] hover:shadow-[0_0_35px_rgba(6,182,212,0.6)] hover:-translate-y-0.5"
              >
                Run Collision Scan
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
              <button
                type="button"
                onClick={() => setLocation("/orbital-view")}
                className="cursor-pointer flex items-center gap-2 px-7 py-3.5 bg-white/10 hover:bg-white/15 active:scale-95 border border-white/20 text-white font-semibold rounded-xl transition-all hover:-translate-y-0.5 shadow-lg"
              >
                <Globe className="w-4 h-4 text-cyan-400" />
                3D Orbital View
              </button>
            </motion.div>
          </div>
        </div>

        {/* Gradient overlay to blend earth into bottom */}
        <div className="absolute bottom-0 left-0 right-0 h-48 bg-gradient-to-t from-[#020b18] to-transparent z-10 pointer-events-none" />
      </section>

      {/* Stats */}
      <section className="relative z-10 container mx-auto px-6 pb-24 -mt-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <StatCard label="Tracked Objects" value="16,949" sub="Active + Debris" icon={Crosshair} color="bg-cyan-500" delay={0.4} />
          <StatCard label="Active Satellites" value="2,850+" sub="In current dataset" icon={Satellite} color="bg-blue-500" delay={0.5} />
          <StatCard label="Debris Objects" value="14,099" sub="Cosmos, Iridium, ASAT" icon={AlertTriangle} color="bg-orange-500" delay={0.6} />
          <StatCard label="Scan Window" value="72 Hours" sub="Max prediction range" icon={Activity} color="bg-violet-500" delay={0.7} />
        </div>

        {/* How it works */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
          className="mt-16 grid md:grid-cols-3 gap-6"
        >
          {[
            {
              step: "01",
              title: "Select Satellite",
              desc: "Search through 2,850+ active satellites tracked via real Two-Line Element data.",
              icon: Search,
              color: "text-cyan-400"
            },
            {
              step: "02",
              title: "Run SGP4 Analysis",
              desc: "Our engine propagates orbital paths for all 16,949 objects and computes conjunctions.",
              icon: ShieldAlert,
              color: "text-violet-400"
            },
            {
              step: "03",
              title: "Download PDF Report",
              desc: "Get a detailed collision report with object IDs, exact timestamps, and miss distances.",
              icon: Activity,
              color: "text-emerald-400"
            }
          ].map(({ step, title, desc, icon: Icon, color }) => (
            <div key={step} className="bg-black/30 border border-white/8 rounded-2xl p-6 backdrop-blur-sm">
              <div className="text-xs font-mono text-slate-600 font-bold tracking-widest mb-3">{step}</div>
              <Icon className={`w-7 h-7 ${color} mb-4`} />
              <h3 className="font-display text-lg font-bold text-white mb-2">{title}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{desc}</p>
            </div>
          ))}
        </motion.div>
      </section>
    </div>
  );
}
