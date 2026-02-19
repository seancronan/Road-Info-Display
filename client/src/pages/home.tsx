import { Activity, Mountain, ChevronRight, Snowflake } from "lucide-react";
import { motion } from "framer-motion";

const states = [
  {
    id: "california",
    name: "California",
    subtitle: "Sierra Nevada, Southern Sierra, San Bernardino, Eastern Sierra",
    routes: "I-80, US-50, SR-89, SR-88, SR-18",
    href: "/california",
    color: "from-amber-500/20 to-amber-600/5",
    borderColor: "border-amber-500/30",
    iconColor: "text-amber-400",
    available: true,
  },
  {
    id: "colorado",
    name: "Colorado",
    subtitle: "I-70 Corridor, Vail, Breckenridge, Loveland, Wolf Creek",
    routes: "I-70, US-6, SR-9, SR-91, US-160",
    href: "/colorado",
    color: "from-blue-500/20 to-blue-600/5",
    borderColor: "border-blue-500/30",
    iconColor: "text-blue-400",
    available: true,
  },
  {
    id: "utah",
    name: "Utah",
    subtitle: "Wasatch Front, Little Cottonwood, Big Cottonwood, Park City",
    routes: "SR-210, SR-190, SR-224, US-189",
    href: "/utah",
    color: "from-red-500/20 to-red-600/5",
    borderColor: "border-red-500/30",
    iconColor: "text-red-400",
    available: true,
  },
];

export default function Home() {
  return (
    <div className="min-h-screen pb-20 max-w-2xl mx-auto bg-[hsl(var(--background))] border-x border-[hsl(var(--border))/0.3] shadow-2xl relative">
      <header className="glass-panel border-b border-[hsl(var(--border))/0.5] p-6 text-center">
        <div className="flex items-center justify-center gap-2 mb-2">
          <Activity className="w-7 h-7 text-primary" />
          <h1 className="text-2xl font-bold font-display tracking-tight text-white" data-testid="text-app-title">MountainRoads</h1>
        </div>
        <p className="text-sm text-white/50">Live mountain road conditions, chain controls, closures & weather</p>
        <div className="flex items-center justify-center gap-2 mt-3">
          <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            LIVE DATA
          </span>
          <span className="text-[10px] font-mono text-white/30 bg-white/5 px-2 py-0.5 rounded-full flex items-center gap-1.5">
            <Snowflake className="w-3 h-3" /> WINTER 2025-26
          </span>
        </div>
      </header>

      <main className="p-4 space-y-4">
        <h2 className="font-display font-bold text-sm text-white/60 uppercase tracking-wider px-1">Select a State</h2>
        
        {states.map((state, i) => (
          <motion.a
            key={state.id}
            href={state.href}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1, duration: 0.3 }}
            className={`block glass-panel rounded-xl overflow-hidden border ${state.borderColor} hover:bg-white/5 transition-all group`}
            data-testid={`link-state-${state.id}`}
          >
            <div className={`bg-gradient-to-r ${state.color} p-5`}>
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <Mountain className={`w-5 h-5 ${state.iconColor}`} />
                    <h3 className="font-display font-bold text-xl text-white">{state.name}</h3>
                  </div>
                  <p className="text-sm text-white/60 mt-1">{state.subtitle}</p>
                  <p className="text-xs text-white/30 mt-2 font-mono">{state.routes}</p>
                </div>
                <ChevronRight className="w-5 h-5 text-white/30 group-hover:text-white/60 group-hover:translate-x-1 transition-all mt-1" />
              </div>
            </div>
          </motion.a>
        ))}

        <div className="glass-panel rounded-xl p-4 mt-6">
          <p className="text-xs text-white/40 text-center leading-relaxed">
            Data sources: Caltrans CWWP (CA), National Weather Service (all states).
            Colorado and Utah road condition data requires free API keys from their respective DOTs.
          </p>
        </div>
      </main>
    </div>
  );
}
