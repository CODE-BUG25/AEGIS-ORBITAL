import { useState } from "react";
import { Link } from "wouter";
import { Search as SearchIcon, Satellite, Radar, ChevronRight, AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import { Navbar } from "@/components/layout/Navbar";
import { useSatellites } from "@/hooks/use-space";
import { useDebounce } from "@/hooks/use-debounce";

export default function Satellites() {
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebounce(searchTerm, 500);

  const { data: satellites, isLoading, isError } = useSatellites(debouncedSearch, 50);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      
      <main className="flex-1 container mx-auto px-4 py-12">
        <div className="mb-12 text-center md:text-left md:flex md:items-end md:justify-between">
          <div>
            <h1 className="font-display text-4xl font-bold text-white mb-3">Fleet Tracker</h1>
            <p className="text-slate-400 max-w-xl">
              Search the database of active satellites. Select an asset to propagate its orbit and run collision avoidance analysis.
            </p>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative max-w-2xl mx-auto md:mx-0 mb-10">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <SearchIcon className="h-5 w-5 text-slate-400" />
          </div>
          <input
            type="text"
            className="block w-full pl-12 pr-4 py-4 bg-card/50 border border-white/10 rounded-2xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent backdrop-blur-sm transition-all shadow-lg"
            placeholder="Search by satellite name (e.g., ISS, STARLINK)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {/* Results */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-card rounded-2xl p-6 border border-white/5 animate-pulse">
                <div className="w-10 h-10 bg-white/10 rounded-lg mb-4" />
                <div className="h-6 bg-white/10 rounded w-3/4 mb-2" />
                <div className="h-4 bg-white/10 rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="p-8 rounded-2xl border border-destructive/20 bg-destructive/10 flex flex-col items-center text-center">
            <AlertTriangle className="w-12 h-12 text-destructive mb-4" />
            <h3 className="text-lg font-bold text-white mb-2">Error loading satellites</h3>
            <p className="text-slate-400">Please check your connection and try again.</p>
          </div>
        ) : satellites?.length === 0 ? (
          <div className="p-12 rounded-2xl border border-white/5 bg-card/30 flex flex-col items-center text-center backdrop-blur-sm">
            <Radar className="w-16 h-16 text-slate-600 mb-4" />
            <h3 className="text-xl font-bold text-white mb-2">No signatures found</h3>
            <p className="text-slate-400">Adjust your search parameters to locate a satellite.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {satellites?.map((sat, idx) => (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.05 }}
                key={sat.id}
              >
                <Link href={`/predict/${sat.id}`} className="block h-full">
                  <div className="h-full bg-card rounded-2xl p-6 border border-white/5 shadow-lg hover:border-primary/40 hover:bg-white/[0.02] hover:-translate-y-1 transition-all group relative overflow-hidden">
                    {/* Hover glow */}
                    <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    
                    <div className="flex justify-between items-start mb-4 relative z-10">
                      <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-primary">
                        <Satellite className="w-6 h-6" />
                      </div>
                      <span className="flex items-center text-xs font-medium text-emerald-400 bg-emerald-400/10 px-2 py-1 rounded-md border border-emerald-400/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mr-1.5 animate-pulse" />
                        Active
                      </span>
                    </div>
                    
                    <h3 className="font-display text-xl font-bold text-white mb-1 group-hover:text-primary transition-colors line-clamp-1 relative z-10">
                      {sat.name}
                    </h3>
                    <p className="text-sm text-slate-400 font-mono text-xs opacity-70 relative z-10">
                      ID: {sat.id} • TLE Data Available
                    </p>

                    <div className="mt-6 flex items-center text-sm font-medium text-primary relative z-10">
                      Run Analysis <ChevronRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
