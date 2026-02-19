import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { motion, AnimatePresence } from "framer-motion";
import {
  Mountain, AlertTriangle, Snowflake, ChevronDown, ChevronRight,
  Phone, Bell, Thermometer, Wind, MapPin, Clock, Shield,
  CloudSnow, Eye, Radio, CheckCircle2, Loader2,
} from "lucide-react";
import {
  ChainControl, WeatherAlert, ForecastLocation,
  getStatusLabel,
} from "@/components/dashboard";

interface TahoeRoute {
  id: string;
  name: string;
  highway: string;
  status: string;
  statusLabel: string;
  controls: ChainControl[];
  closures: any[];
}

interface ElevationData {
  level: string;
  snowing: boolean;
  temperature: number;
  forecast: string;
}

interface SnowLevelResponse {
  northShore: {
    elevation8k: ElevationData;
    elevation7k: ElevationData;
    elevation6k: ElevationData;
    elevation5k: ElevationData;
  };
  southShore: {
    elevation8k: ElevationData;
    elevation7k: ElevationData;
    elevation6k: ElevationData;
    elevation5k: ElevationData;
  };
  lastUpdated: string;
}

interface SnowLevel {
  elevation: number;
  level: string;
  snowing: boolean;
  temperature: number;
  forecast: string;
}

function getRouteStatusColor(status: string) {
  if (status === "HT") return { bg: "bg-red-900", text: "text-white", border: "border-red-800", label: "CLOSED", dot: "bg-red-400" };
  if (status === "R-3") return { bg: "bg-red-50", text: "text-red-700", border: "border-red-200", label: "R3 — Chains All Vehicles", dot: "bg-red-500" };
  if (status === "R-2" || status === "MAX") return { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200", label: "R2 — Chains Required", dot: "bg-amber-500" };
  if (status === "R-1") return { bg: "bg-yellow-50", text: "text-yellow-700", border: "border-yellow-200", label: "R1 — Snow Tires/Chains", dot: "bg-yellow-500" };
  return { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200", label: "No Restrictions", dot: "bg-emerald-500" };
}

function SkeletonCard() {
  return (
    <div className="glass-panel p-6 animate-pulse">
      <div className="h-4 bg-gray-200 rounded w-1/3 mb-3"></div>
      <div className="h-6 bg-gray-200 rounded w-2/3 mb-2"></div>
      <div className="h-4 bg-gray-100 rounded w-1/2"></div>
    </div>
  );
}

export default function TahoeConditions() {
  const { toast } = useToast();
  const [now, setNow] = useState(new Date());
  const [smsPhone, setSmsPhone] = useState("");
  const [smsRoutes, setSmsRoutes] = useState<string[]>([]);
  const [showSmsModal, setShowSmsModal] = useState(false);
  const [snowShore, setSnowShore] = useState<"north" | "south">("north");
  const [expandedAlerts, setExpandedAlerts] = useState<Set<string>>(new Set());

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(interval);
  }, []);

  const { data: routeData, isLoading: routesLoading, error: routesError } = useQuery<{ routes: TahoeRoute[]; lastUpdated: string }>({
    queryKey: ["/api/tahoe/routes"],
    queryFn: async () => {
      const res = await fetch("/api/tahoe/routes");
      if (!res.ok) throw new Error("Failed to fetch routes");
      return res.json();
    },
    refetchInterval: 3 * 60 * 1000,
  });

  const { data: snowData, isLoading: snowLoading } = useQuery<SnowLevelResponse>({
    queryKey: ["/api/tahoe/snow-level"],
    queryFn: async () => {
      const res = await fetch("/api/tahoe/snow-level");
      if (!res.ok) throw new Error("Failed to fetch snow levels");
      return res.json();
    },
    refetchInterval: 15 * 60 * 1000,
  });

  const { data: alertData, isLoading: alertsLoading } = useQuery<{ alerts: WeatherAlert[]; lastUpdated: string }>({
    queryKey: ["/api/weather/alerts"],
    queryFn: async () => {
      const res = await fetch("/api/weather/alerts");
      if (!res.ok) throw new Error("Failed to fetch alerts");
      return res.json();
    },
    refetchInterval: 5 * 60 * 1000,
  });

  const { data: forecastData, isLoading: forecastLoading } = useQuery<{ forecasts: ForecastLocation[]; lastUpdated: string }>({
    queryKey: ["/api/weather/forecast"],
    queryFn: async () => {
      const res = await fetch("/api/weather/forecast");
      if (!res.ok) throw new Error("Failed to fetch forecasts");
      return res.json();
    },
    refetchInterval: 15 * 60 * 1000,
  });

  const subscribeMutation = useMutation({
    mutationFn: async (data: { phone: string; routes: string[] }) => {
      const res = await apiRequest("POST", "/api/sms/subscribe", data);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Subscribed!", description: "You'll receive SMS alerts for selected routes." });
      setShowSmsModal(false);
      setSmsPhone("");
      setSmsRoutes([]);
    },
    onError: (err: Error) => {
      toast({ title: "Subscription Failed", description: err.message, variant: "destructive" });
    },
  });

  const routes = routeData?.routes || [];
  const alerts = alertData?.alerts || [];
  const forecasts = forecastData?.forecasts || [];

  const snowLevels: SnowLevel[] = (() => {
    if (!snowData) return [];
    const shore = snowShore === "north" ? snowData.northShore : snowData.southShore;
    if (!shore) return [];
    return [
      { elevation: 8000, ...shore.elevation8k },
      { elevation: 7000, ...shore.elevation7k },
      { elevation: 6000, ...shore.elevation6k },
      { elevation: 5000, ...shore.elevation5k },
    ];
  })();

  const activeChainCount = routes.reduce((sum, r) => sum + (r.controls?.filter((c: any) => c.status !== "R-0").length || 0), 0);
  const tahoeTemp = forecasts.find(f => f.location === "Donner Pass" || f.location === "Truckee")?.periods?.[0]?.temperature;

  const toggleAlert = (id: string) => {
    setExpandedAlerts(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSmsRoute = (route: string) => {
    setSmsRoutes(prev => prev.includes(route) ? prev.filter(r => r !== route) : [...prev, route]);
  };

  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <header className="bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 text-white" data-testid="hero-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <Mountain className="w-8 h-8 text-blue-200" />
                <span className="text-xs font-mono bg-white/15 px-2.5 py-1 rounded-full flex items-center gap-1.5" data-testid="badge-live">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  LIVE
                </span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight" data-testid="text-app-title">
                Tahoe Conditions
              </h1>
              <p className="text-blue-200 mt-1 text-sm sm:text-base">
                Live road conditions, chain controls & snow levels
              </p>
            </div>
            <div className="text-right text-sm text-blue-200">
              <p className="font-medium text-white" data-testid="text-current-time">
                {now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
              </p>
              <p className="text-xs mt-0.5">
                {now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
              </p>
              {routeData?.lastUpdated && (
                <p className="text-xs text-blue-300 mt-1" data-testid="text-last-updated">
                  Updated {new Date(routeData.lastUpdated).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                </p>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Quick Status Bar */}
      <div className="bg-white border-b border-gray-200 shadow-sm" data-testid="status-bar">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <div className="flex flex-wrap items-center gap-4 sm:gap-8 justify-between">
            <div className="flex flex-wrap items-center gap-4 sm:gap-8">
              <div className="flex items-center gap-2" data-testid="status-chain-controls">
                <div className={`w-2.5 h-2.5 rounded-full ${activeChainCount > 0 ? "bg-amber-500" : "bg-emerald-500"}`}></div>
                <span className="text-sm font-medium text-gray-700">
                  {routesLoading ? "—" : activeChainCount} Chain Control{activeChainCount !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="flex items-center gap-2" data-testid="status-alerts">
                <AlertTriangle className={`w-4 h-4 ${alerts.length > 0 ? "text-amber-500" : "text-gray-400"}`} />
                <span className="text-sm font-medium text-gray-700">
                  {alertsLoading ? "—" : alerts.length} Alert{alerts.length !== 1 ? "s" : ""}
                </span>
              </div>
              {tahoeTemp !== undefined && (
                <div className="flex items-center gap-2" data-testid="status-temperature">
                  <Thermometer className="w-4 h-4 text-blue-500" />
                  <span className="text-sm font-medium text-gray-700">{tahoeTemp}°F at summit</span>
                </div>
              )}
            </div>
            <button
              onClick={() => setShowSmsModal(true)}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              data-testid="button-subscribe"
            >
              <Bell className="w-4 h-4" />
              Subscribe to Alerts
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
        {/* Route Conditions Section */}
        <section data-testid="section-routes">
          <div className="flex items-center gap-2 mb-5">
            <MapPin className="w-5 h-5 text-blue-600" />
            <h2 className="text-xl font-display font-bold text-gray-900">Route Conditions</h2>
          </div>

          {routesLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map(i => <SkeletonCard key={i} />)}
            </div>
          ) : routesError ? (
            <div className="glass-panel p-8 text-center">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
              <p className="text-gray-600">Unable to load route conditions. Please try again later.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {routes.map((route, i) => {
                const colors = getRouteStatusColor(route.status);
                return (
                  <motion.div
                    key={route.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.08, duration: 0.3 }}
                    className={`glass-panel overflow-hidden hover:shadow-md transition-shadow`}
                    data-testid={`card-route-${route.id}`}
                  >
                    <div className="p-5">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="text-xs font-mono text-gray-400 uppercase tracking-wider">{route.highway}</p>
                          <h3 className="text-lg font-display font-bold text-gray-900 mt-0.5">{route.name}</h3>
                        </div>
                        <span className={`w-3 h-3 rounded-full ${colors.dot} mt-1`}></span>
                      </div>
                      <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium ${colors.bg} ${colors.text} border ${colors.border}`} data-testid={`status-route-${route.id}`}>
                        {colors.label}
                      </div>
                      {(route.controls?.length > 0 || route.closures?.length > 0) && (
                        <p className="text-xs text-gray-500 mt-3" data-testid={`text-active-controls-${route.id}`}>
                          {route.controls?.length || 0} control{route.controls?.length !== 1 ? "s" : ""}, {route.closures?.length || 0} closure{route.closures?.length !== 1 ? "s" : ""}
                        </p>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>

        {/* Snow Level Tracker */}
        <section data-testid="section-snow-levels">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <Snowflake className="w-5 h-5 text-blue-600" />
              <h2 className="text-xl font-display font-bold text-gray-900">Snow Level Tracker</h2>
            </div>
            <div className="flex bg-gray-100 rounded-lg p-0.5">
              <button
                onClick={() => setSnowShore("north")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${snowShore === "north" ? "bg-white text-blue-700 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
                data-testid="button-north-shore"
              >
                North Shore
              </button>
              <button
                onClick={() => setSnowShore("south")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${snowShore === "south" ? "bg-white text-blue-700 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
                data-testid="button-south-shore"
              >
                South Shore
              </button>
            </div>
          </div>

          <div className="glass-panel overflow-hidden">
            {snowLoading ? (
              <div className="p-8 text-center text-gray-400">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                <p className="text-sm">Loading snow data...</p>
              </div>
            ) : snowLevels.length === 0 ? (
              <div className="p-8 text-center text-gray-400">
                <CloudSnow className="w-8 h-8 mx-auto mb-2" />
                <p className="text-sm">No snow level data available</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {snowLevels.map((level, i) => (
                  <motion.div
                    key={`${snowShore}-${level.elevation}`}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.06 }}
                    className="flex items-center gap-4 px-5 py-4 hover:bg-blue-50/50 transition-colors"
                    data-testid={`snow-level-${level.elevation}`}
                  >
                    <div className="w-24 shrink-0">
                      <p className="text-sm font-display font-bold text-gray-900">{level.elevation.toLocaleString()} ft</p>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        {level.snowing && (
                          <span className="flex items-center gap-1 text-xs font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                            <Snowflake className="w-3 h-3" /> Snowing
                          </span>
                        )}
                        <span className="text-sm text-gray-600 truncate">{level.forecast}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-lg font-display font-bold text-gray-900">{level.temperature}°F</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Weather Alerts */}
        {(alerts.length > 0 || alertsLoading) && (
          <section data-testid="section-alerts">
            <div className="flex items-center gap-2 mb-5">
              <Shield className="w-5 h-5 text-amber-500" />
              <h2 className="text-xl font-display font-bold text-gray-900">Weather Alerts</h2>
              {alerts.length > 0 && (
                <span className="bg-amber-100 text-amber-700 text-xs font-medium px-2 py-0.5 rounded-full">{alerts.length}</span>
              )}
            </div>

            {alertsLoading ? (
              <SkeletonCard />
            ) : (
              <div className="space-y-3">
                {alerts.map((alert, i) => {
                  const isExpanded = expandedAlerts.has(alert.id);
                  const severityColors = alert.severity === "Extreme"
                    ? "border-red-300 bg-red-50"
                    : alert.severity === "Severe"
                    ? "border-orange-300 bg-orange-50"
                    : "border-yellow-300 bg-yellow-50";
                  const severityText = alert.severity === "Extreme"
                    ? "text-red-700"
                    : alert.severity === "Severe"
                    ? "text-orange-700"
                    : "text-yellow-700";

                  return (
                    <motion.div
                      key={alert.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className={`glass-panel overflow-hidden border ${severityColors} cursor-pointer hover:shadow-md transition-all`}
                      onClick={() => toggleAlert(alert.id)}
                      data-testid={`alert-card-${alert.id}`}
                    >
                      <div className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className={`text-xs font-bold ${severityText} uppercase`}>{alert.severity}</span>
                              <h3 className="text-sm font-semibold text-gray-900">{alert.event}</h3>
                            </div>
                            <p className="text-sm text-gray-600 line-clamp-2">{alert.headline}</p>
                            <p className="text-xs text-gray-400 mt-1">{alert.areaDesc}</p>
                          </div>
                          <ChevronRight className={`w-5 h-5 text-gray-400 shrink-0 ml-2 transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                        </div>
                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              className="overflow-hidden"
                            >
                              <div className="mt-3 pt-3 border-t border-gray-200">
                                <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-line">{alert.description}</p>
                                <div className="flex gap-4 mt-3 text-xs text-gray-400">
                                  {alert.onset && <span>Onset: {new Date(alert.onset).toLocaleString()}</span>}
                                  {alert.expires && <span>Expires: {new Date(alert.expires).toLocaleString()}</span>}
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Forecast Section */}
        <section data-testid="section-forecast">
          <div className="flex items-center gap-2 mb-5">
            <CloudSnow className="w-5 h-5 text-blue-600" />
            <h2 className="text-xl font-display font-bold text-gray-900">Tahoe Area Forecast</h2>
          </div>

          {forecastLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map(i => <SkeletonCard key={i} />)}
            </div>
          ) : forecasts.length === 0 ? (
            <div className="glass-panel p-8 text-center text-gray-400">
              <Eye className="w-8 h-8 mx-auto mb-2" />
              <p className="text-sm">No forecast data available</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {forecasts.map((fc, i) => {
                const period = fc.periods[0];
                if (!period) return null;
                const isSnowy = period.shortForecast.toLowerCase().includes("snow");

                return (
                  <motion.div
                    key={fc.location}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.06 }}
                    className="glass-panel p-5 hover:shadow-md transition-shadow"
                    data-testid={`forecast-card-${fc.location.replace(/\s+/g, "-").toLowerCase()}`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        {isSnowy ? <Snowflake className="w-4 h-4 text-blue-500" /> : <CloudSnow className="w-4 h-4 text-gray-400" />}
                        <h3 className="font-display font-semibold text-gray-900">{fc.location}</h3>
                      </div>
                      <p className="text-2xl font-display font-bold text-gray-900">{period.temperature}°</p>
                    </div>
                    <p className="text-sm text-gray-600 mb-2">{period.shortForecast}</p>
                    <div className="flex items-center gap-3 text-xs text-gray-400">
                      <span className="flex items-center gap-1">
                        <Wind className="w-3 h-3" /> {period.windSpeed} {period.windDirection}
                      </span>
                      {period.probabilityOfPrecipitation > 0 && (
                        <span className="text-blue-500">{period.probabilityOfPrecipitation}% precip</span>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>

        {/* SMS Subscribe Section */}
        <section className="glass-panel p-6 sm:p-8" data-testid="section-subscribe">
          <div className="max-w-xl mx-auto text-center">
            <div className="flex items-center justify-center gap-2 mb-3">
              <Radio className="w-5 h-5 text-blue-600" />
              <h2 className="text-xl font-display font-bold text-gray-900">Get SMS Alerts</h2>
            </div>
            <p className="text-sm text-gray-500 mb-6">
              Receive text messages when chain controls change on your routes.
            </p>

            <div className="space-y-4">
              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-gray-700 text-left mb-1">Phone Number</label>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-500 bg-gray-100 px-3 py-2.5 rounded-lg border border-gray-200">+1</span>
                  <input
                    id="phone"
                    type="tel"
                    placeholder="(555) 123-4567"
                    value={smsPhone}
                    onChange={(e) => setSmsPhone(e.target.value)}
                    className="flex-1 px-4 py-2.5 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    data-testid="input-phone"
                  />
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-gray-700 text-left mb-2">Routes to monitor</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "I-80", label: "I-80 (Donner Pass)" },
                    { id: "US-50", label: "US-50 (Echo Summit)" },
                    { id: "CA-89", label: "CA-89 (Emerald Bay)" },
                    { id: "CA-88", label: "CA-88 (Carson Pass)" },
                  ].map((route) => (
                    <label
                      key={route.id}
                      className={`flex items-center gap-2 p-3 rounded-lg border cursor-pointer transition-all text-sm ${
                        smsRoutes.includes(route.id)
                          ? "border-blue-300 bg-blue-50 text-blue-700"
                          : "border-gray-200 text-gray-600 hover:bg-gray-50"
                      }`}
                      data-testid={`checkbox-route-${route.id}`}
                    >
                      <input
                        type="checkbox"
                        checked={smsRoutes.includes(route.id)}
                        onChange={() => toggleSmsRoute(route.id)}
                        className="sr-only"
                      />
                      {smsRoutes.includes(route.id) ? (
                        <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                      ) : (
                        <div className="w-4 h-4 rounded-full border-2 border-gray-300 shrink-0"></div>
                      )}
                      <span className="text-xs font-medium">{route.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <button
                onClick={() => {
                  if (!smsPhone) {
                    toast({ title: "Phone required", description: "Please enter your phone number.", variant: "destructive" });
                    return;
                  }
                  if (smsRoutes.length === 0) {
                    toast({ title: "Select routes", description: "Please select at least one route.", variant: "destructive" });
                    return;
                  }
                  subscribeMutation.mutate({ phone: `+1${smsPhone.replace(/\D/g, "")}`, routes: smsRoutes });
                }}
                disabled={subscribeMutation.isPending}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
                data-testid="button-submit-subscribe"
              >
                {subscribeMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Phone className="w-4 h-4" />
                )}
                Subscribe
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-white mt-10" data-testid="footer">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <p className="text-xs text-gray-400 text-center leading-relaxed">
            Data sources: Caltrans CWWP (chain controls & closures), National Weather Service (forecasts & alerts).
            <br />
            Information is provided as-is and may not reflect real-time conditions. Always check official sources before travel.
          </p>
        </div>
      </footer>

      {/* SMS Modal Overlay */}
      <AnimatePresence>
        {showSmsModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
            onClick={() => setShowSmsModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-xl shadow-xl max-w-md w-full p-6"
              onClick={e => e.stopPropagation()}
              data-testid="modal-subscribe"
            >
              <h3 className="text-lg font-display font-bold text-gray-900 mb-1">Subscribe to SMS Alerts</h3>
              <p className="text-sm text-gray-500 mb-4">Scroll down to the subscribe section to enter your details.</p>
              <button
                onClick={() => {
                  setShowSmsModal(false);
                  document.querySelector("[data-testid='section-subscribe']")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg transition-colors"
                data-testid="button-modal-go"
              >
                Go to Subscribe Section
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
