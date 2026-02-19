import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, MapPin, AlertTriangle, Eye, Mountain, Thermometer, Wind } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";
import {
  WeatherAlert, ForecastLocation,
  StatusCards, WeatherAlertsSection, ForecastSection, ApiKeyNotice,
} from "@/components/dashboard";
import { Activity, RefreshCw, Bell, ShieldAlert } from "lucide-react";

interface UtahEvent {
  id: string;
  organization: string;
  roadwayName: string;
  direction: string;
  description: string;
  reported: string;
  lastUpdated: string;
  startDate: string;
  plannedEndDate: string;
  lanesAffected: string;
  latitude: number;
  longitude: number;
  eventType: string;
  eventSubType: string;
  isFullClosure: boolean;
  severity: string;
  comment: string;
  name: string;
  eventCategory: string;
  location: string;
  county: string;
  mpStart: string;
  mpEnd: string;
}

interface UtahAlert {
  id: string;
  message: string;
  notes: string;
  startTime: string;
  endTime: string;
  regions: string[];
  highImportance: boolean;
}

interface UtahRoadCondition {
  id: string;
  roadCondition: string;
  weatherCondition: string;
  restriction: string;
  roadwayName: string;
  lastUpdated: string;
}

interface SeasonalInfo {
  seasonalClosureDescription: string;
  seasonalClosureStatus: string;
}

interface UtahMountainPass {
  id: string;
  name: string;
  roadway: string;
  maxElevation: number;
  mountainPassId: string;
  seasonalInfo: SeasonalInfo[];
  stationName: string;
  airTemperature: number | null;
  windDirection: string;
  windSpeed: number | null;
  windGust: number | null;
  surfaceTemp: number | null;
  surfaceStatus: string;
  visibility: string;
  forecasts: any[];
}

interface UtahConditionsResponse {
  events: UtahEvent[];
  alerts: UtahAlert[];
  roadConditions: UtahRoadCondition[];
  mountainPasses: UtahMountainPass[];
  needsApiKey: boolean;
  lastUpdated: string;
}

function getEventColor(eventType: string): string {
  const t = eventType.toLowerCase();
  if (t.includes("closure") || t.includes("closed")) return "text-red-400";
  if (t.includes("restriction") || t.includes("chain") || t.includes("traction")) return "text-amber-400";
  if (t.includes("weather") || t.includes("avalanche")) return "text-blue-400";
  if (t.includes("construction") || t.includes("maintenance") || t.includes("roadwork")) return "text-orange-400";
  if (t.includes("accident") || t.includes("incident")) return "text-red-400";
  return "text-white/70";
}

function getEventBg(eventType: string): string {
  const t = eventType.toLowerCase();
  if (t.includes("closure") || t.includes("closed")) return "bg-red-500/15 border-red-500/30";
  if (t.includes("restriction") || t.includes("chain") || t.includes("traction")) return "bg-amber-500/15 border-amber-500/30";
  if (t.includes("weather") || t.includes("avalanche")) return "bg-blue-500/15 border-blue-500/30";
  if (t.includes("construction") || t.includes("maintenance") || t.includes("roadwork")) return "bg-orange-500/15 border-orange-500/30";
  if (t.includes("accident") || t.includes("incident")) return "bg-red-500/15 border-red-500/30";
  return "bg-white/5 border-white/10";
}

function getSeverityColor(severity: string): string {
  if (severity === "Critical" || severity === "Emergency") return "text-red-400";
  if (severity === "Major") return "text-orange-400";
  if (severity === "Moderate") return "text-amber-400";
  return "text-white/50";
}

function getConditionColor(condition: string): string {
  const c = condition.toLowerCase();
  if (c.includes("closed") || c.includes("impassable")) return "text-red-400";
  if (c.includes("ice") || c.includes("snow") || c.includes("packed")) return "text-blue-400";
  if (c.includes("wet") || c.includes("slush")) return "text-cyan-400";
  return "text-amber-400";
}

function getConditionBg(condition: string): string {
  const c = condition.toLowerCase();
  if (c.includes("closed") || c.includes("impassable")) return "bg-red-500/15 border-red-500/30";
  if (c.includes("ice") || c.includes("snow") || c.includes("packed")) return "bg-blue-500/15 border-blue-500/30";
  return "bg-amber-500/15 border-amber-500/30";
}

function getPassStatusColor(pass: UtahMountainPass): string {
  const closed = pass.seasonalInfo?.some(si => si.seasonalClosureStatus?.toLowerCase().includes("closed"));
  if (closed) return "text-red-400";
  if (pass.surfaceStatus?.toLowerCase().includes("ice") || pass.surfaceStatus?.toLowerCase().includes("snow")) return "text-blue-400";
  return "text-emerald-400";
}

function getPassStatusBg(pass: UtahMountainPass): string {
  const closed = pass.seasonalInfo?.some(si => si.seasonalClosureStatus?.toLowerCase().includes("closed"));
  if (closed) return "bg-red-500/15 border-red-500/30";
  if (pass.surfaceStatus?.toLowerCase().includes("ice") || pass.surfaceStatus?.toLowerCase().includes("snow")) return "bg-blue-500/15 border-blue-500/30";
  return "bg-emerald-500/15 border-emerald-500/30";
}

export default function UtahPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"overview" | "events" | "passes">("overview");
  const [updatesEnabled, setUpdatesEnabled] = useState(true);

  const { data: eventData, isLoading: eventsLoading, refetch: refetchEvents } = useQuery<UtahConditionsResponse>({
    queryKey: ["/api/ut/conditions"],
    refetchInterval: updatesEnabled ? 5 * 60 * 1000 : false,
  });

  const { data: alertData, isLoading: alertsLoading } = useQuery<{ alerts: WeatherAlert[]; lastUpdated: string }>({
    queryKey: ["/api/weather/alerts", "utah"],
    queryFn: async () => {
      const res = await fetch("/api/weather/alerts?region=utah");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    refetchInterval: updatesEnabled ? 5 * 60 * 1000 : false,
  });

  const { data: forecastData, isLoading: forecastLoading } = useQuery<{ forecasts: ForecastLocation[]; lastUpdated: string }>({
    queryKey: ["/api/weather/forecast", "utah"],
    queryFn: async () => {
      const res = await fetch("/api/weather/forecast?region=utah");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    refetchInterval: updatesEnabled ? 15 * 60 * 1000 : false,
  });

  const events = eventData?.events || [];
  const udotAlerts = eventData?.alerts || [];
  const roadConditions = eventData?.roadConditions || [];
  const mountainPasses = eventData?.mountainPasses || [];
  const needsApiKey = eventData?.needsApiKey || false;
  const nwsAlerts = alertData?.alerts || [];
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
              <h1 className="text-xl font-bold font-display tracking-tight text-white" data-testid="text-app-title">Utah</h1>
              <p className="text-[10px] text-white/40">Mountain Road Conditions</p>
            </div>
            <span className="text-[10px] font-mono text-white/30 bg-white/5 px-1.5 py-0.5 rounded">LIVE</span>
          </div>
          <div className="flex items-center gap-2">
            <a href="/" className="p-2 rounded-full bg-white/5 text-white/50 hover:text-white hover:bg-white/10 transition-colors text-xs font-medium" data-testid="link-back-home">
              All States
            </a>
            <button onClick={() => refetchEvents()} className="p-2 rounded-full bg-white/5 text-white/50 hover:text-white hover:bg-white/10 transition-colors" data-testid="button-refresh">
              <RefreshCw className="w-4 h-4" />
            </button>
            <button onClick={toggleUpdates} className={`p-2 rounded-full transition-colors ${updatesEnabled ? 'bg-primary/20 text-primary' : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]'}`} data-testid="button-toggle-updates">
              <Bell className="w-5 h-5" />
            </button>
          </div>
        </div>

        {events.length > 0 && (
          <div className="bg-primary/10 border-y border-primary/30 p-3 flex items-start gap-3 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full warning-stripes"></div>
            <AlertTriangle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-primary font-bold text-sm tracking-wide" data-testid="text-active-events-banner">
                {events.length} ACTIVE EVENT{events.length !== 1 ? 'S' : ''}
              </h3>
              <p className="text-white/80 text-xs mt-0.5 leading-snug">
                Road closures, restrictions, or incidents on mountain routes
              </p>
            </div>
          </div>
        )}

        <div className="flex p-2 gap-2 overflow-x-auto no-scrollbar">
          {(["overview", "events", "passes"] as const).map((tab) => (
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
            {activeTab === "overview" && (
              <div className="space-y-5">
                <StatusCards
                  activeCount={events.length}
                  alertCount={udotAlerts.length + nwsAlerts.length}
                  chainsLoading={eventsLoading}
                  alertsLoading={alertsLoading}
                  label1="Road Events"
                  label2="Alerts"
                />

                {needsApiKey && (
                  <ApiKeyNotice state="Utah" signupUrl="https://prod-ut.ibi511.com/developers/doc" data-testid="notice-api-key" />
                )}

                {udotAlerts.length > 0 && (
                  <div className="glass-panel rounded-xl overflow-hidden" data-testid="section-udot-alerts">
                    <div className="p-4 border-b border-white/10 flex items-center justify-between">
                      <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                        <ShieldAlert className="w-5 h-5 text-amber-400" /> UDOT Alerts
                      </h2>
                      <span className="text-xs text-white/40">{udotAlerts.length}</span>
                    </div>
                    <div className="divide-y divide-white/5 max-h-[400px] overflow-y-auto">
                      {udotAlerts.map((a) => (
                        <div key={a.id} className="p-4 hover:bg-white/5 transition-colors" data-testid={`udot-alert-${a.id}`}>
                          <div className="flex items-center gap-2 mb-1">
                            {a.highImportance && (
                              <span className="text-[10px] font-bold text-red-400 bg-red-500/15 px-1.5 py-0.5 rounded border border-red-500/30">HIGH</span>
                            )}
                          </div>
                          <p className="text-sm text-white/80 leading-relaxed">{a.message}</p>
                          {a.notes && <p className="text-xs text-white/50 mt-1">{a.notes}</p>}
                          <div className="flex items-center gap-3 mt-1.5 text-[10px] text-white/30">
                            {a.startTime && <span>From: {new Date(a.startTime).toLocaleDateString()}</span>}
                            {a.endTime && <span>Until: {new Date(a.endTime).toLocaleDateString()}</span>}
                            {a.regions.length > 0 && <span>{a.regions.join(", ")}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {roadConditions.length > 0 && (
                  <div className="glass-panel rounded-xl overflow-hidden" data-testid="section-road-conditions">
                    <div className="p-4 border-b border-white/10 flex items-center justify-between">
                      <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                        <AlertTriangle className="w-5 h-5 text-primary" /> Road Conditions
                      </h2>
                      <span className="text-xs text-white/40">{roadConditions.length} segments</span>
                    </div>
                    <div className="divide-y divide-white/5 max-h-[400px] overflow-y-auto">
                      {roadConditions.map((rc) => (
                        <div key={rc.id} className="p-4 hover:bg-white/5 transition-colors" data-testid={`road-condition-${rc.id}`}>
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-xs font-bold px-2 py-0.5 rounded border ${getConditionBg(rc.roadCondition)} ${getConditionColor(rc.roadCondition)}`}>
                              {rc.roadCondition}
                            </span>
                            <span className="text-sm font-semibold text-white">{rc.roadwayName}</span>
                          </div>
                          <div className="flex items-center gap-3 mt-1 text-xs text-white/50">
                            {rc.weatherCondition && <span>Weather: {rc.weatherCondition}</span>}
                            {rc.restriction && <span>Restriction: {rc.restriction}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {mountainPasses.length > 0 && (
                  <div className="glass-panel rounded-xl overflow-hidden" data-testid="section-mountain-passes-overview">
                    <div className="p-4 border-b border-white/10 flex items-center justify-between">
                      <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                        <Mountain className="w-5 h-5 text-blue-400" /> Mountain Passes
                      </h2>
                      <button onClick={() => setActiveTab("passes")} className="text-xs text-primary hover:text-primary/80 transition-colors" data-testid="link-view-all-passes">
                        View All →
                      </button>
                    </div>
                    <div className="divide-y divide-white/5">
                      {mountainPasses.slice(0, 5).map((mp) => (
                        <div key={mp.id} className="p-4 hover:bg-white/5 transition-colors" data-testid={`pass-overview-${mp.id}`}>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className={`text-xs font-bold px-2 py-0.5 rounded border ${getPassStatusBg(mp)} ${getPassStatusColor(mp)}`}>
                                {mp.surfaceStatus || "N/A"}
                              </span>
                              <span className="text-sm font-semibold text-white">{mp.name}</span>
                            </div>
                            {mp.airTemperature !== null && (
                              <span className="text-sm font-display font-bold text-white">{mp.airTemperature}°F</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {events.length > 0 && (
                  <div className="glass-panel rounded-xl overflow-hidden" data-testid="section-events-overview">
                    <div className="p-4 border-b border-white/10 flex items-center justify-between">
                      <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                        <AlertTriangle className="w-5 h-5 text-primary" /> Road Events
                      </h2>
                      <button onClick={() => setActiveTab("events")} className="text-xs text-primary hover:text-primary/80 transition-colors" data-testid="link-view-all-events">
                        View All →
                      </button>
                    </div>
                    <div className="divide-y divide-white/5 max-h-[400px] overflow-y-auto">
                      {events.slice(0, 10).map((evt) => (
                        <div key={evt.id} className="p-4 hover:bg-white/5 transition-colors" data-testid={`event-${evt.id}`}>
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-xs font-bold px-2 py-0.5 rounded border ${getEventBg(evt.eventType)} ${getEventColor(evt.eventType)}`}>
                              {evt.eventType}
                            </span>
                            {evt.severity && <span className={`text-[10px] font-bold ${getSeverityColor(evt.severity)}`}>{evt.severity}</span>}
                            {evt.isFullClosure && <span className="text-[10px] font-bold text-red-400 bg-red-500/15 px-1.5 py-0.5 rounded border border-red-500/30">FULL CLOSURE</span>}
                          </div>
                          {evt.roadwayName && <p className="text-sm font-semibold text-white">{evt.roadwayName} {evt.direction}</p>}
                          <p className="text-xs text-white/60 mt-1 leading-relaxed">{evt.description}</p>
                          <div className="flex items-center gap-3 mt-1.5 text-xs text-white/40">
                            {evt.county && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{evt.county}</span>}
                            {evt.lanesAffected && <span>Lanes: {evt.lanesAffected}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <WeatherAlertsSection alerts={nwsAlerts} />
                <ForecastSection forecasts={forecasts} isLoading={forecastLoading} />

                {eventsLoading && alertsLoading && forecastLoading && (
                  <div className="flex flex-col items-center justify-center py-16 text-white/40" data-testid="loading-indicator">
                    <Loader2 className="w-8 h-8 animate-spin mb-3" />
                    <p className="text-sm">Loading live data...</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === "events" && (
              <div className="space-y-5">
                {eventsLoading && (
                  <div className="flex flex-col items-center justify-center py-16 text-white/40" data-testid="loading-events">
                    <Loader2 className="w-8 h-8 animate-spin mb-3" />
                    <p className="text-sm">Loading events...</p>
                  </div>
                )}

                {needsApiKey && (
                  <ApiKeyNotice state="Utah" signupUrl="https://prod-ut.ibi511.com/developers/doc" />
                )}

                {!eventsLoading && events.length === 0 && !needsApiKey && (
                  <div className="flex flex-col items-center justify-center py-16 text-white/30" data-testid="empty-events">
                    <Eye className="w-10 h-10 mb-3" />
                    <p className="text-sm font-medium">All clear</p>
                    <p className="text-xs mt-1">No active road events in the Wasatch region</p>
                  </div>
                )}

                {events.map((evt) => (
                  <div key={evt.id} className="glass-panel rounded-xl overflow-hidden relative" data-testid={`event-detail-${evt.id}`}>
                    <div className={`absolute left-0 top-0 bottom-0 w-1 ${evt.eventType.toLowerCase().includes("closure") || evt.isFullClosure ? 'closure-stripes' : 'warning-stripes'}`}></div>
                    <div className="p-4 pl-5">
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded border ${getEventBg(evt.eventType)} ${getEventColor(evt.eventType)}`}>
                          {evt.eventType}
                        </span>
                        {evt.eventSubType && <span className="text-xs text-white/50">{evt.eventSubType}</span>}
                        {evt.severity && <span className={`text-[10px] font-bold ${getSeverityColor(evt.severity)}`}>{evt.severity}</span>}
                        {evt.isFullClosure && <span className="text-[10px] font-bold text-red-400 bg-red-500/15 px-1.5 py-0.5 rounded border border-red-500/30">FULL CLOSURE</span>}
                      </div>
                      {evt.roadwayName && <p className="text-sm font-bold text-white">{evt.roadwayName} {evt.direction}</p>}
                      {evt.name && evt.name !== evt.roadwayName && <p className="text-xs text-white/70 font-medium">{evt.name}</p>}
                      <p className="text-xs text-white/60 mt-1 leading-relaxed">{evt.description}</p>
                      {evt.comment && <p className="text-xs text-white/50 mt-1 italic">{evt.comment}</p>}
                      <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-white/40">
                        {evt.county && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{evt.county}</span>}
                        {evt.lanesAffected && <span>Lanes: {evt.lanesAffected}</span>}
                        {evt.startDate && <span>Started: {new Date(evt.startDate).toLocaleDateString()}</span>}
                        {evt.plannedEndDate && <span>End: {new Date(evt.plannedEndDate).toLocaleDateString()}</span>}
                        {evt.mpStart && <span>MP {evt.mpStart}{evt.mpEnd ? ` - ${evt.mpEnd}` : ""}</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "passes" && (
              <div className="space-y-5">
                {eventsLoading && (
                  <div className="flex flex-col items-center justify-center py-16 text-white/40" data-testid="loading-passes">
                    <Loader2 className="w-8 h-8 animate-spin mb-3" />
                    <p className="text-sm">Loading mountain passes...</p>
                  </div>
                )}

                {needsApiKey && (
                  <ApiKeyNotice state="Utah" signupUrl="https://prod-ut.ibi511.com/developers/doc" />
                )}

                {!eventsLoading && mountainPasses.length === 0 && !needsApiKey && (
                  <div className="flex flex-col items-center justify-center py-16 text-white/30" data-testid="empty-passes">
                    <Mountain className="w-10 h-10 mb-3" />
                    <p className="text-sm font-medium">No pass data available</p>
                    <p className="text-xs mt-1">Mountain pass information is currently unavailable</p>
                  </div>
                )}

                {mountainPasses.map((mp) => (
                  <div key={mp.id} className="glass-panel rounded-xl overflow-hidden relative" data-testid={`pass-detail-${mp.id}`}>
                    <div className={`absolute left-0 top-0 bottom-0 w-1 ${getPassStatusColor(mp) === "text-red-400" ? 'closure-stripes' : getPassStatusColor(mp) === "text-blue-400" ? 'warning-stripes' : 'bg-emerald-500'}`}></div>
                    <div className="p-4 pl-5">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-bold px-2 py-0.5 rounded border ${getPassStatusBg(mp)} ${getPassStatusColor(mp)}`}>
                            {mp.surfaceStatus || "N/A"}
                          </span>
                          <span className="text-sm font-bold text-white">{mp.name}</span>
                        </div>
                        {mp.airTemperature !== null && (
                          <span className="text-lg font-display font-bold text-white" data-testid={`pass-temp-${mp.id}`}>{mp.airTemperature}°F</span>
                        )}
                      </div>

                      <p className="text-xs text-white/70 font-medium">{mp.roadway}</p>
                      {mp.maxElevation > 0 && (
                        <p className="text-xs text-white/50 mt-0.5 flex items-center gap-1">
                          <Mountain className="w-3 h-3" /> {mp.maxElevation.toLocaleString()} ft elevation
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-4 mt-3 text-xs text-white/50">
                        {mp.windSpeed !== null && (
                          <span className="flex items-center gap-1" data-testid={`pass-wind-${mp.id}`}>
                            <Wind className="w-3 h-3" /> {mp.windSpeed} mph {mp.windDirection}
                            {mp.windGust !== null && <span className="text-white/30">(gusts {mp.windGust})</span>}
                          </span>
                        )}
                        {mp.surfaceTemp !== null && (
                          <span className="flex items-center gap-1" data-testid={`pass-surface-${mp.id}`}>
                            <Thermometer className="w-3 h-3" /> Surface: {mp.surfaceTemp}°F
                          </span>
                        )}
                        {mp.visibility && (
                          <span data-testid={`pass-visibility-${mp.id}`}>Visibility: {mp.visibility}</span>
                        )}
                      </div>

                      {mp.seasonalInfo && mp.seasonalInfo.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-white/10">
                          {mp.seasonalInfo.map((si, i) => (
                            <div key={i} className="text-xs" data-testid={`pass-seasonal-${mp.id}-${i}`}>
                              {si.seasonalClosureStatus && (
                                <span className={`font-bold ${si.seasonalClosureStatus.toLowerCase().includes("closed") ? "text-red-400" : "text-emerald-400"}`}>
                                  {si.seasonalClosureStatus}
                                </span>
                              )}
                              {si.seasonalClosureDescription && (
                                <span className="text-white/50 ml-2">{si.seasonalClosureDescription}</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {mp.stationName && (
                        <p className="text-[10px] text-white/30 mt-2">Station: {mp.stationName}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
