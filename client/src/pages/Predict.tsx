import { useState } from "react";
import { useRoute, Link } from "wouter";
import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, Crosshair, ShieldAlert, AlertTriangle, CheckCircle2,
  Clock, Activity, ArrowUpRight, Satellite, FileDown, Zap, Radio
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { useSatellite, usePredictCollision } from "@/hooks/use-space";
import { LoadingRadar } from "@/components/ui/LoadingRadar";

type Conjunction = {
  satelliteId: number;
  debrisId: number;
  debrisName: string;
  time: string;
  distanceKm: number;
  relativeSpeedKmS: number;
};

function getSeverity(distanceKm: number) {
  if (distanceKm < 1)
    return { label: "COLLISION RISK", color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30", glow: "shadow-[0_0_20px_rgba(239,68,68,0.2)]", dot: "bg-red-400", icon: AlertTriangle };
  if (distanceKm < 10)
    return { label: "CRITICAL", color: "text-orange-400", bg: "bg-orange-500/10", border: "border-orange-500/30", glow: "shadow-[0_0_15px_rgba(249,115,22,0.15)]", dot: "bg-orange-400", icon: AlertTriangle };
  if (distanceKm < 50)
    return { label: "WARNING", color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/30", glow: "shadow-[0_0_10px_rgba(245,158,11,0.1)]", dot: "bg-amber-400", icon: ShieldAlert };
  return { label: "NOTICE", color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30", glow: "", dot: "bg-emerald-400", icon: Activity };
}

async function generatePDF(satellite: any, conjunctions: Conjunction[], hoursAhead: number) {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();

  // Dark header background
  doc.setFillColor(2, 11, 24);
  doc.rect(0, 0, W, 297, 'F');

  // Header bar
  doc.setFillColor(0, 180, 220);
  doc.rect(0, 0, W, 2, 'F');

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(0, 210, 255);
  doc.text('ORBITAL COLLISION ASSESSMENT', W / 2, 22, { align: 'center' });

  doc.setFontSize(9);
  doc.setTextColor(100, 140, 180);
  doc.text('AEGIS ORBITAL — CLASSIFIED REPORT', W / 2, 29, { align: 'center' });

  // Divider
  doc.setDrawColor(0, 100, 140);
  doc.line(15, 34, W - 15, 34);

  // Generated date
  doc.setFontSize(8);
  doc.setTextColor(80, 120, 160);
  doc.text(`Generated: ${new Date().toUTCString()}`, 15, 40);
  doc.text(`Prediction Window: +${hoursAhead} hours`, W - 15, 40, { align: 'right' });

  // Satellite section
  let y = 52;
  doc.setFillColor(10, 25, 45);
  doc.roundedRect(12, y - 6, W - 24, 54, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 200, 255);
  doc.text('SATELLITE IDENTIFICATION', 18, y);
  y += 8;

  const fields: [string, string][] = [
    ['Name', satellite.name],
    ['NORAD ID', String(satellite.id)],
    ['Type', satellite.type?.toUpperCase() || 'SATELLITE'],
    ['Data Source', satellite.sourceFile || 'TLE Database'],
    ['Status', satellite.isActive ? 'OPERATIONAL' : 'UNKNOWN'],
  ];

  fields.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(80, 130, 180);
    doc.text(label + ':', 18, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(200, 220, 240);
    doc.text(value, 60, y);
    y += 6;
  });

  // TLE Section
  y += 4;
  doc.setFillColor(10, 25, 45);
  doc.roundedRect(12, y - 4, W - 24, 26, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0, 200, 255);
  doc.text('TWO-LINE ELEMENT (TLE) DATA', 18, y + 2);
  y += 9;
  doc.setFont('courier', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(150, 200, 220);
  doc.text(satellite.tleLine1, 18, y);
  y += 5;
  doc.text(satellite.tleLine2, 18, y);
  y += 12;

  // Conjunction analysis
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(0, 200, 255);
  doc.text('CONJUNCTION ANALYSIS', 15, y);
  y += 2;

  doc.setFontSize(8);
  doc.setTextColor(80, 130, 180);
  doc.text(`${conjunctions.length} potential conjunction event(s) detected within ${hoursAhead}-hour window`, 15, y + 5);
  y += 10;

  if (conjunctions.length === 0) {
    doc.setFillColor(5, 30, 20);
    doc.roundedRect(12, y, W - 24, 16, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(50, 200, 100);
    doc.text('✓  TRAJECTORY CLEAR — NO COLLISION RISK DETECTED', W / 2, y + 10, { align: 'center' });
    y += 24;
  } else {
    autoTable(doc, {
      startY: y,
      head: [['#', 'DEBRIS OBJECT', 'OBJECT ID', 'TIME OF CLOSEST APPROACH (UTC)', 'MISS DIST. (km)', 'REL. SPEED (km/s)', 'RISK']],
      body: conjunctions.map((c, i) => {
        const sev = getSeverity(c.distanceKm);
        return [
          i + 1,
          c.debrisName,
          c.debrisId,
          format(new Date(c.time), "yyyy-MM-dd HH:mm:ss"),
          c.distanceKm.toFixed(3),
          c.relativeSpeedKmS.toFixed(2),
          sev.label,
        ];
      }),
      headStyles: {
        fillColor: [0, 50, 80],
        textColor: [0, 200, 255],
        fontSize: 7,
        fontStyle: 'bold',
        halign: 'center',
      },
      bodyStyles: {
        fillColor: [5, 15, 30],
        textColor: [180, 210, 240],
        fontSize: 7.5,
      },
      alternateRowStyles: { fillColor: [8, 22, 42] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { cellWidth: 45 },
        2: { halign: 'center', cellWidth: 20 },
        3: { halign: 'center', cellWidth: 40 },
        4: { halign: 'center', cellWidth: 22 },
        5: { halign: 'center', cellWidth: 22 },
        6: { halign: 'center', cellWidth: 18 },
      },
      margin: { left: 12, right: 12 },
      didParseCell: (data) => {
        if (data.column.index === 6 && data.section === 'body') {
          const risk = String(data.cell.raw);
          if (risk.includes('COLLISION')) data.cell.styles.textColor = [255, 80, 80];
          else if (risk === 'CRITICAL') data.cell.styles.textColor = [255, 140, 60];
          else if (risk === 'WARNING') data.cell.styles.textColor = [255, 200, 60];
          else data.cell.styles.textColor = [80, 220, 120];
        }
      },
    });
    y = (doc as any).lastAutoTable.finalY + 12;
  }

  // Footer
  const pageCount = (doc.internal as any).getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFillColor(0, 180, 220);
    doc.rect(0, 294, W, 3, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(60, 100, 140);
    doc.text('AEGIS ORBITAL COMMAND SYSTEM — CONFIDENTIAL', 15, 291);
    doc.text(`Page ${i} / ${pageCount}`, W - 15, 291, { align: 'right' });
  }

  doc.save(`collision-report-${satellite.name.replace(/\s+/g, '_')}-${Date.now()}.pdf`);
}

export default function Predict() {
  const [, params] = useRoute("/predict/:id");
  const satelliteId = params?.id ? parseInt(params.id, 10) : 0;
  const [hoursAhead, setHoursAhead] = useState<number>(24);

  const { data: satellite, isLoading: isLoadingSat } = useSatellite(satelliteId);
  const predictMutation = usePredictCollision();

  const handlePredict = () => {
    predictMutation.mutate({ satelliteId, hoursAhead });
  };

  const handleDownloadPDF = async () => {
    if (!satellite || !predictMutation.data) return;
    await generatePDF(satellite, predictMutation.data, hoursAhead);
  };

  return (
    <div className="min-h-screen bg-[#020b18] text-white flex flex-col">
      <Navbar />

      <main className="flex-1 container mx-auto px-4 py-8 pt-24">
        <Link href="/satellites" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-cyan-400 mb-8 transition-colors group">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          Back to Fleet
        </Link>

        {isLoadingSat ? (
          <div className="animate-pulse flex gap-6">
            <div className="w-1/3 h-80 bg-white/5 rounded-2xl border border-white/5" />
            <div className="w-2/3 h-80 bg-white/5 rounded-2xl border border-white/5" />
          </div>
        ) : !satellite ? (
          <div className="text-center py-20">
            <h2 className="text-2xl font-bold text-white mb-2">Satellite Not Found</h2>
            <p className="text-slate-400">This object is not in the database.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Control Panel */}
            <div className="lg:col-span-4 space-y-5">
              {/* Satellite info */}
              <div className="bg-black/40 backdrop-blur-md rounded-2xl p-6 border border-cyan-500/15 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-40 h-40 bg-cyan-500/5 rounded-full blur-3xl" />
                <div className="flex items-center gap-3 mb-5">
                  <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                    <Satellite className="w-6 h-6 text-cyan-400" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-bold text-white leading-tight line-clamp-2">{satellite.name}</h2>
                    <span className="text-xs font-mono text-slate-500">NORAD #{satellite.id}</span>
                  </div>
                </div>

                <div className="space-y-3 mb-6">
                  <div>
                    <label className="text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-1.5 block">TLE Line 1</label>
                    <div className="font-mono text-[11px] text-cyan-300/70 bg-black/40 p-2.5 rounded-lg border border-white/5 overflow-x-auto whitespace-nowrap">
                      {satellite.tleLine1}
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-1.5 block">TLE Line 2</label>
                    <div className="font-mono text-[11px] text-cyan-300/70 bg-black/40 p-2.5 rounded-lg border border-white/5 overflow-x-auto whitespace-nowrap">
                      {satellite.tleLine2}
                    </div>
                  </div>
                </div>

                <div className="border-t border-white/8 pt-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium text-white">Prediction Window</label>
                    <div className="font-mono font-bold text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-3 py-1 rounded-lg text-sm">
                      +{hoursAhead}h
                    </div>
                  </div>
                  <input
                    type="range" min="1" max="72" step="1"
                    value={hoursAhead}
                    onChange={(e) => setHoursAhead(parseInt(e.target.value, 10))}
                    className="w-full h-1.5 accent-cyan-400 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-600 font-mono">
                    <span>+1h</span><span>+24h</span><span>+48h</span><span>+72h</span>
                  </div>
                </div>

                <button
                  onClick={handlePredict}
                  disabled={predictMutation.isPending}
                  data-testid="button-scan"
                  className="w-full mt-5 py-3.5 px-6 rounded-xl font-bold text-black bg-cyan-400 hover:bg-cyan-300 shadow-[0_0_20px_rgba(6,182,212,0.35)] hover:shadow-[0_0_30px_rgba(6,182,212,0.55)] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 text-sm"
                >
                  {predictMutation.isPending ? (
                    <>
                      <Radio className="w-4 h-4 animate-pulse" />
                      Scanning...
                    </>
                  ) : (
                    <>
                      <Zap className="w-4 h-4" />
                      Initialize Collision Scan
                    </>
                  )}
                </button>
              </div>

              {/* Risk legend */}
              <div className="bg-black/40 backdrop-blur-md rounded-2xl p-5 border border-white/8">
                <div className="text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-4">Risk Levels</div>
                <div className="space-y-2.5 text-sm">
                  {[
                    { dot: "bg-red-400", label: "Collision Risk", range: "< 1 km" },
                    { dot: "bg-orange-400", label: "Critical", range: "1 – 10 km" },
                    { dot: "bg-amber-400", label: "Warning", range: "10 – 50 km" },
                    { dot: "bg-emerald-400", label: "Notice", range: "> 50 km" },
                  ].map((r) => (
                    <div key={r.label} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`w-2.5 h-2.5 rounded-full ${r.dot} shadow-[0_0_6px_currentColor]`} />
                        <span className="text-slate-300">{r.label}</span>
                      </div>
                      <span className="font-mono text-xs text-slate-500">{r.range}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Results Panel */}
            <div className="lg:col-span-8">
              <AnimatePresence mode="wait">
                {predictMutation.isPending ? (
                  <motion.div
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="h-full min-h-[500px] bg-black/30 rounded-2xl border border-white/8 flex items-center justify-center"
                  >
                    <LoadingRadar text={`Scanning ${hoursAhead}h orbital trajectory...`} />
                  </motion.div>
                ) : predictMutation.isSuccess ? (
                  <motion.div
                    key="results"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4"
                  >
                    {/* Results header */}
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-display text-xl font-bold text-white">Conjunction Analysis</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {predictMutation.data.length} event(s) detected • +{hoursAhead}h window
                        </p>
                      </div>
                      {predictMutation.data.length >= 0 && (
                        <button
                          onClick={handleDownloadPDF}
                          data-testid="button-download-pdf"
                          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-500/10 border border-violet-500/25 text-violet-300 hover:bg-violet-500/20 transition-all text-sm font-medium"
                        >
                          <FileDown className="w-4 h-4" />
                          Download PDF Report
                        </button>
                      )}
                    </div>

                    {predictMutation.data.length === 0 ? (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-emerald-500/5 border border-emerald-500/20 rounded-2xl p-16 text-center"
                      >
                        <div className="w-20 h-20 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto mb-6">
                          <CheckCircle2 className="w-10 h-10 text-emerald-400" />
                        </div>
                        <h4 className="text-2xl font-bold text-white mb-3">Trajectory Clear</h4>
                        <p className="text-slate-400 max-w-md mx-auto text-sm leading-relaxed">
                          No conjunction events detected for <span className="text-white font-medium">{satellite.name}</span> within the next {hoursAhead} hours. 
                          Current orbital path is free of tracked debris within 50 km threshold.
                        </p>
                      </motion.div>
                    ) : (
                      <div className="space-y-3">
                        {predictMutation.data.map((c, idx) => {
                          const sev = getSeverity(c.distanceKm);
                          const Icon = sev.icon;
                          return (
                            <motion.div
                              key={`${c.debrisId}-${idx}`}
                              initial={{ opacity: 0, x: 20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: idx * 0.05 }}
                              data-testid={`card-conjunction-${c.debrisId}`}
                              className={`bg-black/40 backdrop-blur-sm rounded-xl p-5 border ${sev.border} ${sev.glow} relative overflow-hidden`}
                            >
                              <div className={`absolute left-0 top-0 bottom-0 w-1 ${sev.dot}`} />

                              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pl-3">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold tracking-widest ${sev.bg} ${sev.color}`}>
                                      <Icon className="w-3 h-3" />
                                      {sev.label}
                                    </span>
                                    <span className="text-xs text-slate-400 flex items-center gap-1 font-mono">
                                      <Clock className="w-3 h-3" />
                                      {format(new Date(c.time), "dd MMM yyyy, HH:mm:ss")} UTC
                                    </span>
                                  </div>
                                  <h4 className="font-display text-base font-bold text-white truncate">
                                    {c.debrisName}
                                  </h4>
                                  <p className="text-xs text-slate-500 font-mono mt-0.5">Object ID: {c.debrisId}</p>
                                </div>

                                <div className="flex items-center gap-4 bg-black/40 rounded-xl px-5 py-3 border border-white/5 shrink-0">
                                  <div>
                                    <p className="text-[10px] text-slate-500 uppercase font-semibold tracking-wider mb-1">Miss Distance</p>
                                    <p className={`font-mono text-xl font-bold ${sev.color}`}>
                                      {c.distanceKm.toFixed(2)}
                                      <span className="text-xs text-slate-500 font-normal ml-1">km</span>
                                    </p>
                                  </div>
                                  <div className="w-px h-10 bg-white/10" />
                                  <div>
                                    <p className="text-[10px] text-slate-500 uppercase font-semibold tracking-wider mb-1 flex items-center gap-1">
                                      Rel. Velocity <ArrowUpRight className="w-3 h-3" />
                                    </p>
                                    <p className="font-mono text-xl font-bold text-white">
                                      {c.relativeSpeedKmS.toFixed(2)}
                                      <span className="text-xs text-slate-500 font-normal ml-1">km/s</span>
                                    </p>
                                  </div>
                                </div>
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <div className="h-full min-h-[500px] bg-black/20 rounded-2xl border border-white/5 border-dashed flex flex-col items-center justify-center text-center p-8">
                    <div className="w-20 h-20 rounded-full bg-cyan-500/5 border border-cyan-500/10 flex items-center justify-center mb-6">
                      <Crosshair className="w-10 h-10 text-slate-600" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-400 mb-2">Ready to Scan</h3>
                    <p className="text-slate-600 text-sm max-w-sm leading-relaxed">
                      Set your prediction window and click <span className="text-slate-400">Initialize Collision Scan</span> to compute potential conjunction events.
                    </p>
                    <div className="mt-6 flex items-center gap-3 text-xs text-slate-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-500/40 animate-pulse" />
                      Engine ready — analyzing {satellite.name}
                    </div>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
