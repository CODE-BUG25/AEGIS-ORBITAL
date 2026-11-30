import { Orbit } from "lucide-react";
import { motion } from "framer-motion";

export function LoadingRadar({ text = "Calculating trajectories..." }: { text?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 space-y-8">
      <div className="relative w-48 h-48 sm:w-64 sm:h-64 rounded-full border border-primary/20 flex items-center justify-center bg-background/50 shadow-[0_0_40px_rgba(124,58,237,0.1)]">
        {/* Radar grids */}
        <div className="absolute inset-4 rounded-full border border-white/5" />
        <div className="absolute inset-12 rounded-full border border-white/5" />
        <div className="absolute inset-20 rounded-full border border-white/5" />
        
        {/* Crosshairs */}
        <div className="absolute w-full h-[1px] bg-white/5" />
        <div className="absolute h-full w-[1px] bg-white/5" />

        {/* Sweeping line */}
        <div className="absolute inset-0 animate-radar radar-sweep origin-center mix-blend-screen" />
        
        {/* Blips appearing */}
        <motion.div 
          className="absolute w-2 h-2 rounded-full bg-accent shadow-[0_0_10px_rgba(14,165,233,1)] top-1/4 left-1/3"
          animate={{ opacity: [0, 1, 0] }}
          transition={{ duration: 3, repeat: Infinity, delay: 0.5 }}
        />
        <motion.div 
          className="absolute w-1.5 h-1.5 rounded-full bg-destructive shadow-[0_0_10px_rgba(225,29,72,1)] bottom-1/3 right-1/4"
          animate={{ opacity: [0, 1, 0] }}
          transition={{ duration: 3, repeat: Infinity, delay: 1.8 }}
        />

        {/* Center icon */}
        <div className="relative z-10 bg-background rounded-full p-3 border border-white/10 shadow-lg">
          <Orbit className="w-6 h-6 text-primary animate-pulse" />
        </div>
      </div>
      
      <div className="flex flex-col items-center gap-2">
        <h3 className="font-display text-xl font-medium text-white tracking-wide">{text}</h3>
        <p className="text-sm text-slate-400 max-w-xs text-center">
          Propagating TLE data and analyzing orbital intersections across thousands of tracked objects.
        </p>
      </div>
    </div>
  );
}
