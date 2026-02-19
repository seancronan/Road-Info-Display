import { useState, useEffect } from "react";
import { 
  AlertTriangle, Car, Snowflake, Clock, Video, Bell, Map, 
  Settings, ChevronRight, Activity, ShieldAlert, CloudRain,
  MapPin, CheckCircle2, ChevronDown
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";

// Mock Data
const CAMERAS = [
  { id: 1, name: "I-80 Donner Pass", elevation: "7,220 ft", status: "Chains R2", image: "/src/assets/images/cam-snow.jpg", time: "LIVE" },
  { id: 2, name: "US-50 Echo Summit", elevation: "7,382 ft", status: "Chains R1", image: "/src/assets/images/cam-night.jpg", time: "LIVE" },
  { id: 3, name: "I-80 Alta", elevation: "3,743 ft", status: "Clear", image: "/src/assets/images/cam-clear.jpg", time: "LIVE" }
];

const INCIDENTS = [
  { id: 1, type: "closure", title: "FULL CLOSURE: Hwy 89", location: "Emerald Bay", desc: "Avalanche control in progress. Expected to open 2:00 PM.", time: "Updated 10m ago" },
  { id: 2, type: "chain", title: "R2 Chain Control", location: "I-80 Kingvale to Donner Lake", desc: "Chains or traction devices required on all vehicles except 4-wheel/all-wheel drive with snow tires.", time: "Active" },
  { id: 3, type: "delay", title: "Accident (Cleared)", location: "US-50 Meyers", desc: "Vehicles moved to shoulder. Residual delays up to 20 mins.", time: "Updated 5m ago" }
];

const TRAVEL_TIMES = [
  { route: "Sacramento → Truckee (I-80)", time: "2h 15m", normal: "1h 45m", delay: true },
  { route: "Sacramento → S. Lake Tahoe (US-50)", time: "1h 55m", normal: "1h 50m", delay: false },
  { route: "Reno → Truckee (I-80W)", time: "35m", normal: "30m", delay: false }
];

export default function Home() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"overview" | "cameras" | "incidents">("overview");
  const [updatesEnabled, setUpdatesEnabled] = useState(true);

  const toggleUpdates = () => {
    setUpdatesEnabled(!updatesEnabled);
    toast({
      title: !updatesEnabled ? "Live Updates Enabled" : "Updates Paused",
      description: !updatesEnabled ? "You will receive push notifications for road changes." : "You have paused notifications for now.",
    });
  };

  return (
    <div className="min-h-screen pb-20 max-w-2xl mx-auto bg-[hsl(var(--background))] border-x border-[hsl(var(--border))/0.3] shadow-2xl relative">
      
      {/* Header */}
      <header className="sticky top-0 z-50 glass-panel border-b border-[hsl(var(--border))/0.5]">
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center gap-2">
            <Activity className="w-6 h-6 text-primary" />
            <h1 className="text-xl font-bold font-display tracking-tight text-white">SierraRoads</h1>
          </div>
          <button 
            onClick={toggleUpdates}
            className={`p-2 rounded-full transition-colors ${updatesEnabled ? 'bg-primary/20 text-primary' : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]'}`}
            data-testid="button-toggle-updates"
          >
            <Bell className="w-5 h-5" />
          </button>
        </div>

        {/* Global Warning Banner - Chain Control */}
        <div className="bg-primary/10 border-y border-primary/30 p-3 flex items-start gap-3 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-1 h-full warning-stripes"></div>
          <AlertTriangle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="text-primary font-bold text-sm tracking-wide">ACTIVE CHAIN CONTROLS</h3>
            <p className="text-white/80 text-xs mt-0.5 leading-snug">R2 restrictions in effect on I-80 & US-50. Maximum speed 25 MPH.</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex p-2 gap-2 overflow-x-auto no-scrollbar">
          {(["overview", "cameras", "incidents"] as const).map((tab) => (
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

      {/* Main Content Area */}
      <main className="p-4 space-y-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === "overview" && <OverviewTab />}
            {activeTab === "cameras" && <CamerasTab />}
            {activeTab === "incidents" && <IncidentsTab />}
          </motion.div>
        </AnimatePresence>
      </main>

    </div>
  );
}

function OverviewTab() {
  return (
    <div className="space-y-6">
      
      {/* Quick Status Grid */}
      <div className="grid grid-cols-2 gap-3">
        <div className="glass-panel p-4 rounded-xl rounded-tl-sm flex flex-col justify-between">
          <div className="flex justify-between items-start mb-4">
            <div className="bg-primary/20 p-2 rounded-lg">
              <Car className="w-5 h-5 text-primary" />
            </div>
            <span className="text-xs font-bold text-primary tracking-wider uppercase">Slow</span>
          </div>
          <div>
            <p className="text-3xl font-display font-bold text-white mb-1">42 <span className="text-sm font-sans font-normal text-white/50">mph</span></p>
            <p className="text-xs text-white/60">Average I-80 Speed</p>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-xl rounded-tr-sm flex flex-col justify-between relative overflow-hidden">
          {/* Subtle snow particle background effect could go here */}
          <div className="flex justify-between items-start mb-4">
            <div className="bg-blue-500/20 p-2 rounded-lg">
              <Snowflake className="w-5 h-5 text-blue-400" />
            </div>
            <span className="text-xs font-bold text-blue-400 tracking-wider uppercase">Snowing</span>
          </div>
          <div>
            <p className="text-xl font-display font-bold text-white mb-1">Above 4k ft</p>
            <p className="text-xs text-white/60">Current Snow Level</p>
          </div>
        </div>
      </div>

      {/* Point to Point Times */}
      <div className="glass-panel rounded-xl overflow-hidden">
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <h2 className="font-display font-bold text-lg text-white flex items-center gap-2">
            <Clock className="w-5 h-5 text-white/60" /> Point-to-Point
          </h2>
        </div>
        <div className="divide-y divide-white/5">
          {TRAVEL_TIMES.map((tt, i) => (
            <div key={i} className="p-4 flex items-center justify-between hover:bg-white/5 transition-colors">
              <div className="pr-4">
                <p className="text-sm font-medium text-white/90 mb-1">{tt.route}</p>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-white/50">Normal: {tt.normal}</span>
                  {tt.delay && <span className="text-primary bg-primary/10 px-1.5 py-0.5 rounded font-medium">+30m delay</span>}
                </div>
              </div>
              <div className={`text-xl font-bold font-display tracking-tight ${tt.delay ? 'text-primary' : 'text-emerald-400'}`}>
                {tt.time}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Map Snapshot */}
      <div className="glass-panel rounded-xl overflow-hidden group cursor-pointer relative">
        <div className="absolute inset-0 bg-gradient-to-t from-[hsl(var(--card))] to-transparent z-10"></div>
        <div className="h-40 bg-[hsl(var(--muted))] relative">
          {/* Placeholder for map */}
          <div className="absolute inset-0 flex items-center justify-center opacity-30">
            <div className="w-full h-full" style={{
              backgroundImage: "radial-gradient(circle at 50% 50%, hsl(var(--primary)/0.2) 0%, transparent 60%)"
            }}></div>
            <Map className="w-20 h-20 text-[hsl(var(--muted-foreground))]" />
          </div>
          <div className="absolute bottom-4 left-4 z-20">
            <h3 className="font-display font-bold text-white text-lg flex items-center gap-2">
              Live Traffic Map <ChevronRight className="w-5 h-5 text-primary group-hover:translate-x-1 transition-transform" />
            </h3>
            <p className="text-xs text-white/70">Tap to explore full route visual</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function CamerasTab() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1">
        <h2 className="font-display font-bold text-lg text-white">Live Feeds</h2>
        <span className="text-xs font-medium bg-emerald-500/20 text-emerald-400 px-2 py-1 rounded-full flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
          REAL-TIME
        </span>
      </div>

      <div className="grid gap-4">
        {CAMERAS.map((cam) => (
          <div key={cam.id} className="glass-panel rounded-xl overflow-hidden group cursor-pointer" data-testid={`camera-card-${cam.id}`}>
            <div className="relative h-48 sm:h-56 bg-black">
              <img 
                src={cam.image} 
                alt={cam.name} 
                className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
              
              {/* Camera Header Overlay */}
              <div className="absolute top-3 left-3 right-3 flex justify-between items-start">
                <div className="bg-black/60 backdrop-blur-md px-2.5 py-1 rounded border border-white/10 flex items-center gap-1.5 text-xs text-white/90 font-medium">
                  <Video className="w-3.5 h-3.5" /> {cam.time}
                </div>
                <div className="bg-black/60 backdrop-blur-md px-2 py-1 rounded border border-white/10 text-xs text-white/90">
                  {cam.elevation}
                </div>
              </div>

              {/* Camera Info Overlay */}
              <div className="absolute bottom-3 left-3 right-3">
                <h3 className="font-display font-bold text-white text-lg mb-1">{cam.name}</h3>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded uppercase ${
                    cam.status.includes('Chain') 
                      ? 'bg-primary/20 text-primary border border-primary/30' 
                      : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  }`}>
                    {cam.status}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function IncidentsTab() {
  return (
    <div className="space-y-4">
      {INCIDENTS.map((inc) => (
        <div key={inc.id} className="glass-panel rounded-xl overflow-hidden relative" data-testid={`incident-card-${inc.id}`}>
          {/* Status strip */}
          <div className={`absolute left-0 top-0 bottom-0 w-1 ${
            inc.type === 'closure' ? 'closure-stripes' : 
            inc.type === 'chain' ? 'warning-stripes' : 
            'bg-white/20'
          }`}></div>

          <div className="p-4 pl-5">
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center gap-2">
                {inc.type === 'closure' ? (
                  <ShieldAlert className="w-5 h-5 text-destructive" />
                ) : inc.type === 'chain' ? (
                  <AlertTriangle className="w-5 h-5 text-primary" />
                ) : (
                  <Clock className="w-5 h-5 text-white/50" />
                )}
                <h3 className={`font-bold text-sm tracking-wide ${
                  inc.type === 'closure' ? 'text-destructive' : 
                  inc.type === 'chain' ? 'text-primary' : 
                  'text-white/80'
                }`}>
                  {inc.title}
                </h3>
              </div>
              <span className="text-[10px] text-white/40">{inc.time}</span>
            </div>

            <div className="flex items-center gap-1.5 mb-3 text-white/70 text-sm font-medium">
              <MapPin className="w-4 h-4" />
              {inc.location}
            </div>

            <p className="text-sm text-white/60 leading-relaxed">
              {inc.desc}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
