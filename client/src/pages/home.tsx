import { useState } from "react";
import { 
  AlertTriangle, Car, Snowflake, Clock, Video, Bell, 
  ChevronRight, Activity, ShieldAlert,
  MapPin, Mountain, RefreshCw, Loader2, 
  CloudSnow, Wind, Eye, Layers, X
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery } from "@tanstack/react-query";

interface ChainControl {
  id: string;
  locationName: string;
  nearbyPlace: string;
  county: string;
  route: string;
  direction: string;
  elevation: string;
  latitude: string;
  longitude: string;
  status: string;
  statusDescription: string;
  statusDate: string;
  statusTime: string;
  inService: boolean;
}

interface Closure {
  id: string;
  route: string;
  beginLocation: string;
  endLocation: string;
  nearbyPlace: string;
  county: string;
  direction: string;
  elevation: string;
  facility: string;
  typeOfClosure: string;
  typeOfWork: string;
  lanesClosed: string;
  totalLanes: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  isIndefinite: boolean;
  estimatedDelay: string;
  isActive: boolean;
}

interface Camera {
  id: string;
  name: string;
  nearbyPlace: string;
  county: string;
  route: string;
  direction: string;
  elevation: string;
  latitude: string;
  longitude: string;
  inService: boolean;
  imageUrl: string;
  streamUrl: string;
}

interface WeatherAlert {
  id: string;
  event: string;
  headline: string;
  description: string;
  severity: string;
  urgency: string;
  certainty: string;
  areaDesc: string;
  onset: string;
  expires: string;
  senderName: string;
}

interface ForecastPeriod {
  name: string;
  temperature: number;
  temperatureUnit: string;
  windSpeed: string;
  windDirection: string;
  shortForecast: string;
  detailedForecast: string;
  probabilityOfPrecipitation: number;
  isDaytime: boolean;
}

interface ForecastLocation {
  location: string;
  latitude: number;
  longitude: number;
  periods: ForecastPeriod[];
}

function formatTimeAgo(dateStr: string, timeStr: string): string {
  if (!dateStr || !timeStr) return "";
  try {
    const dt = new Date(`${dateStr}T${timeStr}`);
    const now = new Date();
    const diffMs = now.getTime() - dt.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${Math.floor(diffHours / 24)}d ago`;
  } catch {
    return "";
  }
}

function getStatusColor(status: string): string {
  if (status === "R-3") return "text-red-400";
  if (status === "R-2" || status === "MAX") return "text-amber-400";
  if (status === "R-1") return "text-yellow-300";
  if (status === "HT") return "text-red-500";
  return "text-emerald-400";
}

function getStatusBg(status: string): string {
  if (status === "R-3" || status === "HT") return "bg-red-500/15 border-red-500/30";
  if (status === "R-2" || status === "MAX") return "bg-amber-500/15 border-amber-500/30";
  if (status === "R-1") return "bg-yellow-400/15 border-yellow-400/30";
  return "bg-emerald-500/15 border-emerald-500/30";
}

function getStatusLabel(status: string): string {
  if (status === "R-0") return "No Chains";
  if (status === "R-1") return "R1 - Snow Tires OK";
  if (status === "R-2") return "R2 - Chains Required";
  if (status === "R-3") return "R3 - Chains All";
  if (status === "HT") return "HELD - Traffic Stopped";
  if (status === "MAX") return "MAX Truck Chains";
  return status;
}

export default function Home() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"overview" | "cameras" | "closures">("overview");
  const [updatesEnabled, setUpdatesEnabled] = useState(true);

  const toggleUpdates = () => {
    setUpdatesEnabled(!updatesEnabled);
    toast({
      title: !updatesEnabled ? "Live Updates Enabled" : "Updates Paused",
      description: !updatesEnabled ? "Data will auto-refresh periodically." : "Auto-refresh paused.",
    });
  };

  const { data: chainData, isLoading: chainsLoading, refetch: refetchChains } = useQuery<{ controls: ChainControl[]; lastUpdated: string }>({
    queryKey: ["/api/chain-controls"],
    refetchInterval: updatesEnabled ? 3 * 60 * 1000 : false,
  });

  const activeChains = (chainData?.controls || []).filter(c => c.status !== "R-0");

  return (
    <div className="min-h-screen pb-20 max-w-2xl mx-auto bg-[hsl(var(--background))] border-x border-[hsl(var(--border))/0.3] shadow-2xl relative">
      
      <header className="sticky top-0 z-50 glass-panel border-b border-[hsl(var(--border))/0.5]">
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center gap-2">
            <Activity className="w-6 h-6 text-primary" />
            <h1 className="text-xl font-bold font-display tracking-tight text-white" data-testid="text-app-title">SierraRoads</h1>
            <span className="text-[10px] font-mono text-white/30 bg-white/5 px-1.5 py-0.5 rounded">LIVE</span>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={() => { refetchChains(); }}
              className="p-2 rounded-full bg-white/5 text-white/50 hover:text-white hover:bg-white/10 transition-colors"
              data-testid="button-refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button 
              onClick={toggleUpdates}
              className={`p-2 rounded-full transition-colors ${updatesEnabled ? 'bg-primary/20 text-primary' : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]'}`}
              data-testid="button-toggle-updates"
            >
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

        <div className="flex p-2 gap-2 overflow-x-auto no-scrollbar">
          {(["overview", "cameras", "closures"] as const).map((tab) => (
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
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === "overview" && <OverviewTab updatesEnabled={updatesEnabled} />}
            {activeTab === "cameras" && <CamerasTab updatesEnabled={updatesEnabled} />}
            {activeTab === "closures" && <ClosuresTab updatesEnabled={updatesEnabled} />}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

function OverviewTab({ updatesEnabled }: { updatesEnabled: boolean }) {
  const { data: chainData, isLoading: chainsLoading } = useQuery<{ controls: ChainControl[]; lastUpdated: string }>({
    queryKey: ["/api/chain-controls"],
    refetchInterval: updatesEnabled ? 3 * 60 * 1000 : false,
  });

  const { data: alertData, isLoading: alertsLoading } = useQuery<{ alerts: WeatherAlert[]; lastUpdated: string }>({
    queryKey: ["/api/weather/alerts"],
    refetchInterval: updatesEnabled ? 5 * 60 * 1000 : false,
  });

  const { data: forecastData, isLoading: forecastLoading } = useQuery<{ forecasts: ForecastLocation[]; lastUpdated: string }>({
    queryKey: ["/api/weather/forecast"],
    refetchInterval: updatesEnabled ? 15 * 60 * 1000 : false,
  });

  const activeChains = (chainData?.controls || []).filter(c => c.status !== "R-0");
  const alerts = alertData?.alerts || [];
  const forecasts = forecastData?.forecasts || [];

  return (
    <div className="space-y-5">

      {/* Quick Status Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="glass-panel p-4 rounded-xl rounded-tl-sm flex flex-col justify-between">
          <div className="flex justify-between items-start mb-3">
            <div className="bg-primary/20 p-2 rounded-lg"><Layers className="w-5 h-5 text-primary" /></div>
            {chainsLoading ? <Loader2 className="w-4 h-4 text-white/30 animate-spin" /> : null}
          </div>
          <div>
            <p className="text-3xl font-display font-bold text-white mb-1" data-testid="text-active-chains">{activeChains.length}</p>
            <p className="text-xs text-white/60">Active Chain Controls</p>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-xl rounded-tr-sm flex flex-col justify-between">
          <div className="flex justify-between items-start mb-3">
            <div className="bg-blue-500/20 p-2 rounded-lg"><CloudSnow className="w-5 h-5 text-blue-400" /></div>
            {alertsLoading ? <Loader2 className="w-4 h-4 text-white/30 animate-spin" /> : null}
          </div>
          <div>
            <p className="text-3xl font-display font-bold text-white mb-1" data-testid="text-active-alerts">{alerts.length}</p>
            <p className="text-xs text-white/60">Weather Alerts</p>
          </div>
        </div>
      </div>

      {/* Active Chain Controls List */}
      {activeChains.length > 0 && (
        <div className="glass-panel rounded-xl overflow-hidden">
          <div className="p-4 border-b border-white/10 flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-primary" /> Chain Controls
            </h2>
            <span className="text-xs text-white/40">{chainData?.lastUpdated ? formatTimeAgo(chainData.lastUpdated.slice(0, 10), chainData.lastUpdated.slice(11, 19)) : ""}</span>
          </div>
          <div className="divide-y divide-white/5 max-h-[400px] overflow-y-auto">
            {activeChains.map((cc) => (
              <div key={cc.id} className="p-4 hover:bg-white/5 transition-colors" data-testid={`chain-control-${cc.id}`}>
                <div className="flex items-start justify-between mb-1.5">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded border ${getStatusBg(cc.status)} ${getStatusColor(cc.status)}`}>
                        {cc.status}
                      </span>
                      <span className="text-sm font-semibold text-white">{cc.route}</span>
                    </div>
                    <p className="text-sm text-white/80 font-medium">{cc.locationName}</p>
                    <div className="flex items-center gap-3 mt-1 text-xs text-white/50">
                      <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{cc.nearbyPlace}</span>
                      <span className="flex items-center gap-1"><Mountain className="w-3 h-3" />{parseInt(cc.elevation).toLocaleString()} ft</span>
                      <span>{cc.direction}</span>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-white/40 mt-2 leading-relaxed">{getStatusLabel(cc.status)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Weather Alerts */}
      {alerts.length > 0 && (
        <div className="glass-panel rounded-xl overflow-hidden">
          <div className="p-4 border-b border-white/10 flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-400" /> Weather Alerts
            </h2>
          </div>
          <div className="divide-y divide-white/5 max-h-[400px] overflow-y-auto">
            {alerts.map((alert) => (
              <AlertCard key={alert.id} alert={alert} />
            ))}
          </div>
        </div>
      )}

      {/* Forecast by Location */}
      {forecasts.length > 0 && (
        <div className="glass-panel rounded-xl overflow-hidden">
          <div className="p-4 border-b border-white/10 flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
              <Snowflake className="w-5 h-5 text-blue-400" /> Snow Forecast
            </h2>
            {forecastLoading && <Loader2 className="w-4 h-4 text-white/30 animate-spin" />}
          </div>
          <div className="divide-y divide-white/5">
            {forecasts.map((fc) => (
              <ForecastCard key={fc.location} forecast={fc} />
            ))}
          </div>
        </div>
      )}

      {chainsLoading && alertsLoading && forecastLoading && (
        <div className="flex flex-col items-center justify-center py-16 text-white/40">
          <Loader2 className="w-8 h-8 animate-spin mb-3" />
          <p className="text-sm">Loading live data...</p>
        </div>
      )}
    </div>
  );
}

function AlertCard({ alert }: { alert: WeatherAlert }) {
  const [expanded, setExpanded] = useState(false);
  const severityColor = alert.severity === "Extreme" ? "text-red-400" : alert.severity === "Severe" ? "text-orange-400" : "text-yellow-300";

  return (
    <div className="p-4 cursor-pointer hover:bg-white/5 transition-colors" onClick={() => setExpanded(!expanded)} data-testid={`alert-card-${alert.id}`}>
      <div className="flex items-start justify-between mb-1">
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold ${severityColor}`}>{alert.severity}</span>
          <h3 className="text-sm font-semibold text-white">{alert.event}</h3>
        </div>
        <ChevronRight className={`w-4 h-4 text-white/30 transition-transform ${expanded ? 'rotate-90' : ''}`} />
      </div>
      <p className="text-xs text-white/60 mb-1">{alert.headline}</p>
      <p className="text-[10px] text-white/30">{alert.areaDesc}</p>
      {expanded && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          className="mt-3 pt-3 border-t border-white/10"
        >
          <p className="text-xs text-white/50 leading-relaxed whitespace-pre-line">{alert.description}</p>
          {alert.onset && <p className="text-[10px] text-white/30 mt-2">Onset: {new Date(alert.onset).toLocaleString()}</p>}
          {alert.expires && <p className="text-[10px] text-white/30">Expires: {new Date(alert.expires).toLocaleString()}</p>}
        </motion.div>
      )}
    </div>
  );
}

function ForecastCard({ forecast }: { forecast: ForecastLocation }) {
  const [expanded, setExpanded] = useState(false);
  const currentPeriod = forecast.periods[0];
  if (!currentPeriod) return null;

  const isSnowy = currentPeriod.shortForecast.toLowerCase().includes("snow");

  return (
    <div className="p-4 cursor-pointer hover:bg-white/5 transition-colors" onClick={() => setExpanded(!expanded)}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          {isSnowy ? <Snowflake className="w-4 h-4 text-blue-400" /> : <Wind className="w-4 h-4 text-white/40" />}
          <h3 className="font-semibold text-sm text-white">{forecast.location}</h3>
        </div>
        <div className="text-right">
          <p className="text-lg font-display font-bold text-white">{currentPeriod.temperature}°{currentPeriod.temperatureUnit}</p>
        </div>
      </div>
      <div className="flex items-center gap-3 text-xs text-white/50">
        <span>{currentPeriod.shortForecast}</span>
        <span>{currentPeriod.windSpeed} {currentPeriod.windDirection}</span>
        {currentPeriod.probabilityOfPrecipitation > 0 && (
          <span className="text-blue-400">{currentPeriod.probabilityOfPrecipitation}% precip</span>
        )}
      </div>
      {expanded && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          className="mt-3 pt-3 border-t border-white/10 space-y-2"
        >
          {forecast.periods.slice(1).map((p, i) => (
            <div key={i} className="flex items-center justify-between text-xs">
              <span className="text-white/70 w-28 shrink-0">{p.name}</span>
              <span className="text-white/50 flex-1 text-center">{p.shortForecast}</span>
              <span className="text-white font-medium w-12 text-right">{p.temperature}°{p.temperatureUnit}</span>
            </div>
          ))}
        </motion.div>
      )}
    </div>
  );
}

function CamerasTab({ updatesEnabled }: { updatesEnabled: boolean }) {
  const [selectedCamera, setSelectedCamera] = useState<Camera | null>(null);

  const { data: cameraData, isLoading } = useQuery<{ cameras: Camera[]; lastUpdated: string }>({
    queryKey: ["/api/cameras"],
    refetchInterval: updatesEnabled ? 2 * 60 * 1000 : false,
  });

  const cameras = cameraData?.cameras || [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1">
        <h2 className="font-display font-bold text-lg text-white">Caltrans Cameras</h2>
        <span className="text-xs font-medium bg-emerald-500/20 text-emerald-400 px-2 py-1 rounded-full flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
          {cameras.length} FEEDS
        </span>
      </div>

      {isLoading && (
        <div className="flex flex-col items-center justify-center py-16 text-white/40">
          <Loader2 className="w-8 h-8 animate-spin mb-3" />
          <p className="text-sm">Loading cameras...</p>
        </div>
      )}

      <div className="grid gap-4">
        {cameras.map((cam) => (
          <div 
            key={cam.id} 
            className="glass-panel rounded-xl overflow-hidden group cursor-pointer" 
            onClick={() => setSelectedCamera(cam)}
            data-testid={`camera-card-${cam.id}`}
          >
            <div className="relative h-48 sm:h-56 bg-black">
              <img 
                src={`/api/camera-image?url=${encodeURIComponent(cam.imageUrl)}`}
                alt={cam.name} 
                className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-700"
                loading="lazy"
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
              
              <div className="absolute top-3 left-3 right-3 flex justify-between items-start">
                <div className="bg-black/60 backdrop-blur-md px-2.5 py-1 rounded border border-white/10 flex items-center gap-1.5 text-xs text-white/90 font-medium">
                  <Video className="w-3.5 h-3.5" /> LIVE
                </div>
                <div className="bg-black/60 backdrop-blur-md px-2 py-1 rounded border border-white/10 text-xs text-white/90 flex items-center gap-1">
                  <Mountain className="w-3 h-3" /> {parseInt(cam.elevation).toLocaleString()} ft
                </div>
              </div>

              <div className="absolute bottom-3 left-3 right-3">
                <h3 className="font-display font-bold text-white text-lg mb-1">{cam.name}</h3>
                <div className="flex items-center gap-2 text-xs text-white/70">
                  <MapPin className="w-3 h-3" />
                  <span>{cam.nearbyPlace}, {cam.county} Co.</span>
                  <span className="text-white/40">|</span>
                  <span>{cam.route} {cam.direction}</span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Full Screen Camera Modal */}
      <AnimatePresence>
        {selectedCamera && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/95 flex flex-col"
            onClick={() => setSelectedCamera(null)}
          >
            <div className="flex items-center justify-between p-4 shrink-0">
              <div>
                <h3 className="font-display font-bold text-white text-lg">{selectedCamera.name}</h3>
                <p className="text-xs text-white/50">{selectedCamera.route} {selectedCamera.direction} - {selectedCamera.nearbyPlace} ({parseInt(selectedCamera.elevation).toLocaleString()} ft)</p>
              </div>
              <button className="p-2 bg-white/10 rounded-full" data-testid="button-close-camera">
                <X className="w-5 h-5 text-white" />
              </button>
            </div>
            <div className="flex-1 flex items-center justify-center p-4">
              <img 
                src={`/api/camera-image?url=${encodeURIComponent(selectedCamera.imageUrl)}`}
                alt={selectedCamera.name}
                className="max-w-full max-h-full object-contain rounded-lg"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ClosuresTab({ updatesEnabled }: { updatesEnabled: boolean }) {
  const { data: closureData, isLoading: closuresLoading } = useQuery<{ closures: Closure[]; lastUpdated: string }>({
    queryKey: ["/api/closures"],
    refetchInterval: updatesEnabled ? 5 * 60 * 1000 : false,
  });

  const { data: chainData, isLoading: chainsLoading } = useQuery<{ controls: ChainControl[]; lastUpdated: string }>({
    queryKey: ["/api/chain-controls"],
    refetchInterval: updatesEnabled ? 3 * 60 * 1000 : false,
  });

  const closures = closureData?.closures || [];
  const activeChains = (chainData?.controls || []).filter(c => c.status !== "R-0");
  const heldTraffic = activeChains.filter(c => c.status === "HT");
  const fullClosures = closures.filter(c => c.typeOfClosure === "Full");
  const laneClosures = closures.filter(c => c.typeOfClosure === "Lane");
  const isLoading = closuresLoading && chainsLoading;

  return (
    <div className="space-y-5">
      {isLoading && (
        <div className="flex flex-col items-center justify-center py-16 text-white/40">
          <Loader2 className="w-8 h-8 animate-spin mb-3" />
          <p className="text-sm">Loading closures...</p>
        </div>
      )}

      {/* Held Traffic */}
      {heldTraffic.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-display font-bold text-base text-red-400 flex items-center gap-2 px-1">
            <ShieldAlert className="w-5 h-5" /> Traffic Held
          </h3>
          {heldTraffic.map((cc) => (
            <div key={cc.id} className="glass-panel rounded-xl overflow-hidden relative" data-testid={`held-traffic-${cc.id}`}>
              <div className="absolute left-0 top-0 bottom-0 w-1 closure-stripes"></div>
              <div className="p-4 pl-5">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/30">{cc.status}</span>
                  <span className="text-sm font-bold text-white">{cc.route}</span>
                </div>
                <p className="text-sm text-white/80 font-medium">{cc.locationName}</p>
                <div className="flex items-center gap-3 mt-1.5 text-xs text-white/50">
                  <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{cc.nearbyPlace}</span>
                  <span className="flex items-center gap-1"><Mountain className="w-3 h-3" />{parseInt(cc.elevation).toLocaleString()} ft</span>
                </div>
                <p className="text-xs text-red-400/70 mt-2">{cc.statusDescription}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full Closures */}
      {fullClosures.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-display font-bold text-base text-red-400 flex items-center gap-2 px-1">
            <X className="w-5 h-5" /> Full Closures ({fullClosures.length})
          </h3>
          {fullClosures.slice(0, 20).map((cl) => (
            <ClosureCard key={cl.id} closure={cl} />
          ))}
        </div>
      )}

      {/* Lane Closures */}
      {laneClosures.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-display font-bold text-base text-amber-400 flex items-center gap-2 px-1">
            <Car className="w-5 h-5" /> Lane Closures ({laneClosures.length})
          </h3>
          {laneClosures.slice(0, 20).map((cl) => (
            <ClosureCard key={cl.id} closure={cl} />
          ))}
        </div>
      )}

      {!isLoading && fullClosures.length === 0 && laneClosures.length === 0 && heldTraffic.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-white/30">
          <Eye className="w-10 h-10 mb-3" />
          <p className="text-sm font-medium">No active closures</p>
          <p className="text-xs mt-1">All roads in District 3 are open</p>
        </div>
      )}
    </div>
  );
}

function ClosureCard({ closure }: { closure: Closure }) {
  const isFull = closure.typeOfClosure === "Full";

  return (
    <div className="glass-panel rounded-xl overflow-hidden relative" data-testid={`closure-card-${closure.id}`}>
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${isFull ? 'closure-stripes' : 'warning-stripes'}`}></div>
      <div className="p-4 pl-5">
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-bold px-2 py-0.5 rounded border ${isFull ? 'bg-red-500/15 border-red-500/30 text-red-400' : 'bg-amber-500/15 border-amber-500/30 text-amber-400'}`}>
              {closure.typeOfClosure}
            </span>
            <span className="text-sm font-bold text-white">{closure.route}</span>
          </div>
          {closure.isActive && (
            <span className="text-[10px] font-bold bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded">NOW</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-white/70 text-sm mb-1.5">
          <MapPin className="w-3.5 h-3.5 shrink-0" />
          <span>{closure.beginLocation}{closure.endLocation && closure.endLocation !== closure.beginLocation ? ` → ${closure.endLocation}` : ""}</span>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/50">
          <span>{closure.nearbyPlace}, {closure.county} Co.</span>
          <span>{closure.facility} - {closure.typeOfWork}</span>
          {closure.lanesClosed && <span>Lanes: {closure.lanesClosed}</span>}
        </div>

        <div className="flex items-center gap-3 mt-2 text-[10px] text-white/30">
          <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{closure.startDate} {closure.startTime?.slice(0,5)}</span>
          {!closure.isIndefinite && <span>→ {closure.endDate} {closure.endTime?.slice(0,5)}</span>}
          {closure.isIndefinite && <span className="text-red-400/50">Indefinite</span>}
        </div>
      </div>
    </div>
  );
}
