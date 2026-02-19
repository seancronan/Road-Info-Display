import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, MapPin, Mountain, AlertTriangle, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChainControl, Closure, WeatherAlert, ForecastLocation,
  StatusCards, ChainControlsList, WeatherAlertsSection, ForecastSection,
  ClosuresSection, AlertCard, getStatusColor, getStatusBg, getStatusLabel,
  formatTimeAgo, ClosureCard,
} from "@/components/dashboard";
import { Activity, RefreshCw, Bell, ShieldAlert, Layers, CloudSnow, Snowflake, Car, X, Clock } from "lucide-react";

const DISTRICTS = [
  { id: "d3", label: "Sierra Nevada", short: "Sierra" },
  { id: "d6", label: "Southern Sierra", short: "S. Sierra" },
  { id: "d8", label: "San Bernardino", short: "San Bern." },
  { id: "d9", label: "Eastern Sierra", short: "E. Sierra" },
];

export default function CaliforniaPage() {
  const { toast } = useToast();
  const [activeDistrict, setActiveDistrict] = useState("d3");
  const [activeTab, setActiveTab] = useState<"overview" | "closures">("overview");
  const [updatesEnabled, setUpdatesEnabled] = useState(true);

  const { data: chainData, isLoading: chainsLoading, refetch: refetchChains } = useQuery<{ controls: ChainControl[]; lastUpdated: string }>({
    queryKey: ["/api/ca/chain-controls", activeDistrict],
    queryFn: async () => {
      const res = await fetch(`/api/ca/chain-controls?district=${activeDistrict}`);
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    refetchInterval: updatesEnabled ? 3 * 60 * 1000 : false,
  });

  const { data: closureData, isLoading: closuresLoading } = useQuery<{ closures: Closure[]; lastUpdated: string }>({
    queryKey: ["/api/ca/closures", activeDistrict],
    queryFn: async () => {
      const res = await fetch(`/api/ca/closures?district=${activeDistrict}`);
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    refetchInterval: updatesEnabled ? 5 * 60 * 1000 : false,
  });

  const { data: alertData, isLoading: alertsLoading } = useQuery<{ alerts: WeatherAlert[]; lastUpdated: string }>({
    queryKey: ["/api/weather/alerts", "california"],
    queryFn: async () => {
      const res = await fetch("/api/weather/alerts?region=california");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    refetchInterval: updatesEnabled ? 5 * 60 * 1000 : false,
  });

  const { data: forecastData, isLoading: forecastLoading } = useQuery<{ forecasts: ForecastLocation[]; lastUpdated: string }>({
    queryKey: ["/api/weather/forecast", "california"],
    queryFn: async () => {
      const res = await fetch("/api/weather/forecast?region=california");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    refetchInterval: updatesEnabled ? 15 * 60 * 1000 : false,
  });

  const activeChains = (chainData?.controls || []).filter(c => c.status !== "R-0");
  const alerts = alertData?.alerts || [];
  const forecasts = forecastData?.forecasts || [];

  const toggleUpdates = () => {
    setUpdatesEnabled(!updatesEnabled);
    toast({
      title: !updatesEnabled ? "Live Updates Enabled" : "Updates Paused",
      description: !updatesEnabled ? "Data will auto-refresh periodically." : "Auto-refresh paused.",
    });
  };

  return (
    <div className="min-h-screen pb-20 max-w-2xl mx-auto bg-[hsl(var(--background))] border-x border-[hsl(var(--border))/0.3] shadow-2xl relative">
      <header className="sticky top-0 z-50 glass-panel border-b border-[hsl(var(--border))/0.5]">
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center gap-2">
            <Activity className="w-6 h-6 text-primary" />
            <div>
              <h1 className="text-xl font-bold font-display tracking-tight text-white" data-testid="text-app-title">California</h1>
              <p className="text-[10px] text-white/40">Mountain Road Conditions</p>
            </div>
            <span className="text-[10px] font-mono text-white/30 bg-white/5 px-1.5 py-0.5 rounded">LIVE</span>
          </div>
          <div className="flex items-center gap-2">
            <a href="/" className="p-2 rounded-full bg-white/5 text-white/50 hover:text-white hover:bg-white/10 transition-colors text-xs font-medium" data-testid="link-back-home">
              All States
            </a>
            <button onClick={() => refetchChains()} className="p-2 rounded-full bg-white/5 text-white/50 hover:text-white hover:bg-white/10 transition-colors" data-testid="button-refresh">
              <RefreshCw className="w-4 h-4" />
            </button>
            <button onClick={toggleUpdates} className={`p-2 rounded-full transition-colors ${updatesEnabled ? 'bg-primary/20 text-primary' : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]'}`} data-testid="button-toggle-updates">
              <Bell className="w-5 h-5" />
            </button>
          </div>
        </div>

        {activeChains.length > 0 && (
          <div className="bg-primary/10 border-y border-primary/30 p-3 flex items-start gap-3 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full warning-stripes"></div>
            <AlertTriangle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-primary font-bold text-sm tracking-wide">
                {activeChains.length} ACTIVE CHAIN CONTROL{activeChains.length !== 1 ? 'S' : ''}
              </h3>
              <p className="text-white/80 text-xs mt-0.5 leading-snug">
                {activeChains.filter(c => c.status === "HT").length > 0 && "Traffic HELD at some locations. "}
                {activeChains.filter(c => c.status === "R-2").length > 0 && "R2 restrictions active. "}
                {activeChains.filter(c => c.status === "R-3").length > 0 && "R3 (all vehicles must chain). "}
              </p>
            </div>
          </div>
        )}

        <div className="flex p-2 gap-1.5 overflow-x-auto no-scrollbar">
          {DISTRICTS.map((d) => (
            <button
              key={d.id}
              onClick={() => setActiveDistrict(d.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
                activeDistrict === d.id
                  ? 'bg-primary/20 text-primary border border-primary/30'
                  : 'text-white/50 hover:bg-white/5 hover:text-white/80 border border-transparent'
              }`}
              data-testid={`district-${d.id}`}
            >
              {d.short}
            </button>
          ))}
        </div>

        <div className="flex p-2 pt-0 gap-2 overflow-x-auto no-scrollbar">
          {(["overview", "closures"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 min-w-[100px] px-3 py-2 text-sm font-medium rounded-lg transition-all capitalize ${
                activeTab === tab
                  ? 'bg-white/10 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.1)]'
                  : 'text-white/50 hover:bg-white/5 hover:text-white/80'
              }`}
              data-testid={`tab-${tab}`}
            >
              {tab}
            </button>
          ))}
        </div>
      </header>

      <main className="p-4 space-y-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeTab}-${activeDistrict}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === "overview" && (
              <div className="space-y-5">
                <StatusCards
                  activeCount={activeChains.length}
                  alertCount={alerts.length}
                  chainsLoading={chainsLoading}
                  alertsLoading={alertsLoading}
                />
                <ChainControlsList chains={chainData?.controls || []} lastUpdated={chainData?.lastUpdated} />
                <WeatherAlertsSection alerts={alerts} />
                <ForecastSection forecasts={forecasts} isLoading={forecastLoading} />
                {chainsLoading && alertsLoading && forecastLoading && (
                  <div className="flex flex-col items-center justify-center py-16 text-white/40">
                    <Loader2 className="w-8 h-8 animate-spin mb-3" />
                    <p className="text-sm">Loading live data...</p>
                  </div>
                )}
              </div>
            )}
            {activeTab === "closures" && (
              <ClosuresSection
                closures={closureData?.closures || []}
                chains={chainData?.controls || []}
                closuresLoading={closuresLoading}
                chainsLoading={chainsLoading}
                noDataMessage={`All roads in ${DISTRICTS.find(d => d.id === activeDistrict)?.label || "this district"} are open`}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
