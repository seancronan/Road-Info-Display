import type { Express } from "express";
import { createServer, type Server } from "http";
import { log } from "./index";
import { storage } from "./storage";

const NWS_USER_AGENT = "SierraRoads/1.0 (sierraroads@replit.app)";

const CALTRANS_DISTRICTS: Record<string, { base: string; label: string }> = {
  d3: { base: "https://cwwp2.dot.ca.gov/data/d3", label: "Sierra Nevada (District 3)" },
  d9: { base: "https://cwwp2.dot.ca.gov/data/d9", label: "Eastern Sierra (District 9)" },
};

const TAHOE_NWS = {
  points: [
    { name: "Donner Pass", lat: 39.3177, lon: -120.3288 },
    { name: "Echo Summit", lat: 38.8122, lon: -120.0370 },
    { name: "Truckee", lat: 39.3280, lon: -120.1833 },
    { name: "North Lake Tahoe", lat: 39.2260, lon: -120.0424 },
    { name: "South Lake Tahoe", lat: 38.9399, lon: -119.9772 },
  ],
  alertKeywords: ["sierra", "tahoe", "donner", "truckee", "placer", "nevada county", "el dorado", "alpine"],
  alertStates: ["CA", "NV"],
};

const TAHOE_ROUTES = [
  { id: "i80", name: "Donner Pass", highway: "I-80", filter: "80" },
  { id: "us50", name: "Echo Summit", highway: "US-50", filter: "50" },
  { id: "ca89", name: "Emerald Bay", highway: "CA-89", filter: "89" },
  { id: "ca88", name: "Carson Pass", highway: "CA-88", filter: "88" },
];

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

const cache = new Map<string, CacheEntry<any>>();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > entry.ttl) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCache<T>(key: string, data: T, ttlMs: number): void {
  cache.set(key, { data, timestamp: Date.now(), ttl: ttlMs });
}

async function fetchWithTimeout(url: string, headers: Record<string, string> = {}, timeoutMs = 10000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

function parseChainControls(raw: any) {
  return (raw.data || []).map((item: any) => {
    const cc = item.cc;
    return {
      id: cc.index,
      locationName: cc.location?.locationName || "",
      nearbyPlace: cc.location?.nearbyPlace || "",
      county: cc.location?.county || "",
      route: cc.location?.route || "",
      direction: cc.location?.direction || "",
      elevation: cc.location?.elevation || "",
      latitude: cc.location?.latitude || "",
      longitude: cc.location?.longitude || "",
      status: cc.statusData?.status || "R-0",
      statusDescription: cc.statusData?.statusDescription || "",
      statusDate: cc.statusData?.statusTimestamp?.statusDate || "",
      statusTime: cc.statusData?.statusTimestamp?.statusTime || "",
      inService: cc.inService === "true",
    };
  });
}

function parseClosures(raw: any) {
  const now = Date.now();
  return (raw.data || []).map((item: any) => {
    const lcs = item.lcs;
    const cl = lcs.closure;
    const loc = lcs.location;
    return {
      id: lcs.index,
      route: loc?.begin?.beginRoute || "",
      beginLocation: loc?.begin?.beginLocationName || "",
      endLocation: loc?.end?.endLocationName || "",
      nearbyPlace: loc?.begin?.beginNearbyPlace || "",
      county: loc?.begin?.beginCounty || "",
      direction: loc?.travelFlowDirection || "",
      elevation: loc?.begin?.beginElevation || "",
      latitude: loc?.begin?.beginLatitude || "",
      longitude: loc?.begin?.beginLongitude || "",
      facility: cl?.facility || "",
      typeOfClosure: cl?.typeOfClosure || "",
      typeOfWork: cl?.typeOfWork || "",
      lanesClosed: cl?.lanesClosed || "",
      totalLanes: cl?.totalExistingLanes || "",
      startDate: cl?.closureTimestamp?.closureStartDate || "",
      startTime: cl?.closureTimestamp?.closureStartTime || "",
      endDate: cl?.closureTimestamp?.closureEndDate || "",
      endTime: cl?.closureTimestamp?.closureEndTime || "",
      isIndefinite: cl?.closureTimestamp?.isClosureEndIndefinite === "true",
      estimatedDelay: cl?.estimatedDelay || "Not Reported",
      isActive: cl?.closureTimestamp?.closureStartEpoch
        ? parseInt(cl.closureTimestamp.closureStartEpoch) * 1000 <= now
        : false,
    };
  }).filter((c: any) => !!c.route);
}

const winterEvents = ["Winter Storm", "Winter Weather", "Blizzard", "Avalanche", "Wind Chill", "Freeze", "Ice Storm", "Heavy Snow"];

function filterAlerts(raw: any, keywords: string[]) {
  return (raw.features || [])
    .filter((f: any) => {
      const props = f.properties;
      const areaDesc = (props.areaDesc || "").toLowerCase();
      const headline = (props.headline || "").toLowerCase();
      const event = props.event || "";
      const isRegion = keywords.some(k => areaDesc.includes(k) || headline.includes(k));
      const isWinter = winterEvents.some(e => event.includes(e));
      return isRegion || isWinter;
    })
    .map((f: any) => {
      const props = f.properties;
      return {
        id: props.id,
        event: props.event,
        headline: props.headline,
        description: props.description,
        severity: props.severity,
        urgency: props.urgency,
        certainty: props.certainty,
        areaDesc: props.areaDesc,
        onset: props.onset,
        expires: props.expires,
        senderName: props.senderName,
      };
    });
}

async function fetchForecasts(points: { name: string; lat: number; lon: number }[]) {
  const results = await Promise.allSettled(
    points.map(async (pt) => {
      const pointRes = await fetchWithTimeout(
        `https://api.weather.gov/points/${pt.lat},${pt.lon}`,
        { "User-Agent": NWS_USER_AGENT }
      );
      if (!pointRes.ok) throw new Error(`NWS Points returned ${pointRes.status}`);
      const pointData = await pointRes.json() as any;

      const forecastUrl = pointData.properties?.forecast;
      if (!forecastUrl) throw new Error("No forecast URL");

      const forecastRes = await fetchWithTimeout(forecastUrl, { "User-Agent": NWS_USER_AGENT });
      if (!forecastRes.ok) throw new Error(`NWS Forecast returned ${forecastRes.status}`);
      const forecastData = await forecastRes.json() as any;

      const periods = (forecastData.properties?.periods || []).slice(0, 6).map((p: any) => ({
        name: p.name,
        temperature: p.temperature,
        temperatureUnit: p.temperatureUnit,
        windSpeed: p.windSpeed,
        windDirection: p.windDirection,
        shortForecast: p.shortForecast,
        detailedForecast: p.detailedForecast,
        probabilityOfPrecipitation: p.probabilityOfPrecipitation?.value || 0,
        isDaytime: p.isDaytime,
      }));

      return {
        location: pt.name,
        latitude: pt.lat,
        longitude: pt.lon,
        periods,
      };
    })
  );

  return results
    .filter((r): r is PromiseFulfilledResult<any> => r.status === "fulfilled")
    .map(r => r.value);
}

const STATUS_PRIORITY: Record<string, number> = {
  "R-3": 5,
  "R-2": 4,
  "R-1": 3,
  "R-0": 1,
};

const STATUS_LABELS: Record<string, string> = {
  "R-0": "No Restrictions",
  "R-1": "Chains Required (R1)",
  "R-2": "Chains or Snow Tires (R2)",
  "R-3": "Chains Required on All Vehicles (R3)",
};

function getWorstStatus(controls: any[]): string {
  let worst = "R-0";
  let worstPriority = 0;
  for (const c of controls) {
    const p = STATUS_PRIORITY[c.status] || 0;
    if (p > worstPriority) {
      worstPriority = p;
      worst = c.status;
    }
  }
  return worst;
}

function parseSnowLevelFromForecast(detailedForecast: string): number | null {
  const match = detailedForecast.match(/snow\s+level[s]?\s+(?:around|near|at|dropping to|rising to|between)?\s*(\d[\d,]*)\s*(?:feet|ft)/i);
  if (match) {
    return parseInt(match[1].replace(/,/g, ""), 10);
  }
  return null;
}

function buildElevationData(temperature: number | null, forecast: string, snowLevel: number | null) {
  const elevations = [
    { key: "elevation8k", level: "8,000 ft", ft: 8000 },
    { key: "elevation7k", level: "7,000 ft", ft: 7000 },
    { key: "elevation6k", level: "6,000 ft", ft: 6000 },
    { key: "elevation5k", level: "5,000 ft", ft: 5000 },
  ];

  const forecastLower = forecast.toLowerCase();
  const hasSnowKeyword = forecastLower.includes("snow") || forecastLower.includes("blizzard") || forecastLower.includes("flurries");

  const result: Record<string, any> = {};
  for (const elev of elevations) {
    let snowing = false;
    if (snowLevel !== null) {
      snowing = elev.ft >= snowLevel;
    } else if (hasSnowKeyword) {
      snowing = temperature !== null ? temperature <= 36 : elev.ft >= 7000;
    }

    result[elev.key] = {
      level: elev.level,
      snowing,
      temperature,
      forecast,
    };
  }
  return result;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  app.get("/api/ca/chain-controls", async (req, res) => {
    try {
      const district = (req.query.district as string) || "d3";
      const dist = CALTRANS_DISTRICTS[district];
      if (!dist) return res.status(400).json({ error: "Invalid district" });

      const cacheKey = `cc-${district}`;
      const cached = getCached<any>(cacheKey);
      if (cached) return res.json(cached);

      const response = await fetchWithTimeout(`${dist.base}/cc/ccStatusD0${district.slice(1)}.json`);
      if (!response.ok) throw new Error(`Caltrans CC API (${district}) returned ${response.status}`);
      const raw = await response.json() as any;

      const controls = parseChainControls(raw);
      const result = { controls, district, districtLabel: dist.label, lastUpdated: new Date().toISOString() };
      setCache(cacheKey, result, 3 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`CA chain controls error: ${err.message}`, "caltrans");
      res.status(500).json({ error: "Failed to fetch chain control data" });
    }
  });

  app.get("/api/ca/closures", async (req, res) => {
    try {
      const district = (req.query.district as string) || "d3";
      const dist = CALTRANS_DISTRICTS[district];
      if (!dist) return res.status(400).json({ error: "Invalid district" });

      const cacheKey = `closures-${district}`;
      const cached = getCached<any>(cacheKey);
      if (cached) return res.json(cached);

      const response = await fetchWithTimeout(`${dist.base}/lcs/lcsStatusD0${district.slice(1)}.json`);
      if (!response.ok) throw new Error(`Caltrans LCS API (${district}) returned ${response.status}`);
      const raw = await response.json() as any;

      const closures = parseClosures(raw);
      const result = { closures, district, districtLabel: dist.label, lastUpdated: new Date().toISOString() };
      setCache(cacheKey, result, 5 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`CA closures error: ${err.message}`, "caltrans");
      res.status(500).json({ error: "Failed to fetch closure data" });
    }
  });

  app.get("/api/weather/alerts", async (_req, res) => {
    try {
      const cacheKey = "nws-alerts-tahoe";
      const cached = getCached<any>(cacheKey);
      if (cached) return res.json(cached);

      const stateParams = TAHOE_NWS.alertStates.map(s => `area=${s}`).join("&");
      const response = await fetchWithTimeout(
        `https://api.weather.gov/alerts/active?${stateParams}`,
        { "User-Agent": NWS_USER_AGENT, "Accept": "application/geo+json" }
      );
      if (!response.ok) throw new Error(`NWS Alerts API returned ${response.status}`);
      const raw = await response.json() as any;

      const alerts = filterAlerts(raw, TAHOE_NWS.alertKeywords);
      const result = { alerts, region: "tahoe", lastUpdated: new Date().toISOString() };
      setCache(cacheKey, result, 5 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`NWS alerts error: ${err.message}`, "nws");
      res.status(500).json({ error: "Failed to fetch weather alerts" });
    }
  });

  app.get("/api/weather/forecast", async (_req, res) => {
    try {
      const cacheKey = "nws-forecast-tahoe";
      const cached = getCached<any>(cacheKey);
      if (cached) return res.json(cached);

      const forecasts = await fetchForecasts(TAHOE_NWS.points);
      const result = { forecasts, region: "tahoe", lastUpdated: new Date().toISOString() };
      setCache(cacheKey, result, 15 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`NWS forecast error: ${err.message}`, "nws");
      res.status(500).json({ error: "Failed to fetch forecast data" });
    }
  });

  app.get("/api/tahoe/routes", async (_req, res) => {
    try {
      const cacheKey = "tahoe-routes";
      const cached = getCached<any>(cacheKey);
      if (cached) return res.json(cached);

      const dist = CALTRANS_DISTRICTS.d3;
      const [ccRes, lcsRes] = await Promise.allSettled([
        fetchWithTimeout(`${dist.base}/cc/ccStatusD03.json`),
        fetchWithTimeout(`${dist.base}/lcs/lcsStatusD03.json`),
      ]);

      let allControls: any[] = [];
      if (ccRes.status === "fulfilled" && ccRes.value.ok) {
        const raw = await ccRes.value.json() as any;
        allControls = parseChainControls(raw);
      }

      let allClosures: any[] = [];
      if (lcsRes.status === "fulfilled" && lcsRes.value.ok) {
        const raw = await lcsRes.value.json() as any;
        allClosures = parseClosures(raw);
      }

      const routes = TAHOE_ROUTES.map(tr => {
        const controls = allControls.filter(c => c.route.includes(tr.filter));
        const closures = allClosures.filter(c => c.route.includes(tr.filter));
        const status = getWorstStatus(controls);
        return {
          id: tr.id,
          name: tr.name,
          highway: tr.highway,
          status,
          statusLabel: STATUS_LABELS[status] || status,
          controls,
          closures,
        };
      });

      const result = { routes, lastUpdated: new Date().toISOString() };
      setCache(cacheKey, result, 3 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`Tahoe routes error: ${err.message}`, "tahoe");
      res.status(500).json({ error: "Failed to fetch Tahoe route data" });
    }
  });

  app.get("/api/tahoe/snow-level", async (_req, res) => {
    try {
      const cacheKey = "tahoe-snow-level";
      const cached = getCached<any>(cacheKey);
      if (cached) return res.json(cached);

      const gridPoints = [
        { name: "northShore", office: "REV", gridX: 78, gridY: 88 },
        { name: "southShore", office: "REV", gridX: 80, gridY: 82 },
      ];

      const results = await Promise.allSettled(
        gridPoints.map(async (gp) => {
          const gridUrl = `https://api.weather.gov/gridpoints/${gp.office}/${gp.gridX},${gp.gridY}`;
          const gridRes = await fetchWithTimeout(gridUrl, { "User-Agent": NWS_USER_AGENT });
          if (!gridRes.ok) throw new Error(`NWS grid data returned ${gridRes.status}`);
          const gridData = await gridRes.json() as any;

          const snowLevelValues = gridData.properties?.snowLevel?.values || [];
          let currentSnowLevel: number | null = null;
          if (snowLevelValues.length > 0) {
            const metersValue = snowLevelValues[0].value;
            if (metersValue !== null) {
              currentSnowLevel = Math.round(metersValue * 3.28084);
            }
          }

          const forecastUrl = `https://api.weather.gov/gridpoints/${gp.office}/${gp.gridX},${gp.gridY}/forecast`;
          const forecastRes = await fetchWithTimeout(forecastUrl, { "User-Agent": NWS_USER_AGENT });
          let forecastText = "";
          let temperature: number | null = null;
          if (forecastRes.ok) {
            const forecastData = await forecastRes.json() as any;
            const periods = forecastData.properties?.periods || [];
            if (periods.length > 0) {
              forecastText = periods[0].detailedForecast || periods[0].shortForecast || "";
              temperature = periods[0].temperature;
            }
            const textSnowLevel = parseSnowLevelFromForecast(forecastText);
            if (textSnowLevel && !currentSnowLevel) {
              currentSnowLevel = textSnowLevel;
            }
          }

          return {
            name: gp.name,
            data: buildElevationData(temperature, forecastText, currentSnowLevel),
          };
        })
      );

      const snowData: Record<string, any> = {};
      for (const r of results) {
        if (r.status === "fulfilled") {
          snowData[r.value.name] = r.value.data;
        } else {
          const defaultData = buildElevationData(null, "Data unavailable", null);
          if (!snowData.northShore) snowData.northShore = defaultData;
          if (!snowData.southShore) snowData.southShore = defaultData;
        }
      }

      if (!snowData.northShore) snowData.northShore = buildElevationData(null, "Data unavailable", null);
      if (!snowData.southShore) snowData.southShore = buildElevationData(null, "Data unavailable", null);

      const result = { ...snowData, lastUpdated: new Date().toISOString() };
      setCache(cacheKey, result, 15 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`Tahoe snow level error: ${err.message}`, "tahoe");
      res.status(500).json({ error: "Failed to fetch snow level data" });
    }
  });

  app.post("/api/sms/subscribe", async (req, res) => {
    try {
      const { phone, routes } = req.body;

      if (!phone || typeof phone !== "string") {
        return res.status(400).json({ error: "Phone number is required" });
      }

      const phoneRegex = /^\+?1?\d{10,15}$/;
      const cleanPhone = phone.replace(/[\s\-\(\)]/g, "");
      if (!phoneRegex.test(cleanPhone)) {
        return res.status(400).json({ error: "Invalid phone number format" });
      }

      if (!routes || !Array.isArray(routes) || routes.length === 0) {
        return res.status(400).json({ error: "At least one route is required" });
      }

      const existing = await storage.getSmsSubscriberByPhone(cleanPhone);
      if (existing) {
        const updated = await storage.updateSmsSubscriber(existing.id, {
          routes,
          active: true,
        });
        return res.json(updated);
      }

      const subscriber = await storage.createSmsSubscriber({
        phone: cleanPhone,
        routes,
      });
      res.json(subscriber);
    } catch (err: any) {
      log(`SMS subscribe error: ${err.message}`, "sms");
      res.status(500).json({ error: "Failed to subscribe" });
    }
  });

  app.post("/api/sms/unsubscribe", async (req, res) => {
    try {
      const { phone } = req.body;

      if (!phone || typeof phone !== "string") {
        return res.status(400).json({ error: "Phone number is required" });
      }

      const cleanPhone = phone.replace(/[\s\-\(\)]/g, "");
      const subscriber = await storage.getSmsSubscriberByPhone(cleanPhone);
      if (!subscriber) {
        return res.status(404).json({ error: "Subscriber not found" });
      }

      await storage.updateSmsSubscriber(subscriber.id, { active: false });
      res.json({ success: true, message: "Unsubscribed successfully" });
    } catch (err: any) {
      log(`SMS unsubscribe error: ${err.message}`, "sms");
      res.status(500).json({ error: "Failed to unsubscribe" });
    }
  });

  app.get("/api/sms/status", async (req, res) => {
    try {
      const phone = req.query.phone as string;
      if (!phone) {
        return res.status(400).json({ error: "Phone number is required" });
      }

      const cleanPhone = phone.replace(/[\s\-\(\)]/g, "");
      const subscriber = await storage.getSmsSubscriberByPhone(cleanPhone);
      if (!subscriber) {
        return res.json({ subscribed: false });
      }

      res.json({
        subscribed: true,
        active: subscriber.active,
        phone: subscriber.phone,
        routes: subscriber.routes,
        createdAt: subscriber.createdAt,
      });
    } catch (err: any) {
      log(`SMS status error: ${err.message}`, "sms");
      res.status(500).json({ error: "Failed to check subscription status" });
    }
  });

  // ============ TAHOE ROUTES (aggregated from D3 chain controls) ============
  const TAHOE_ROUTES = [
    { id: "i80", name: "Donner Pass", highway: "I-80", routeMatch: "I-80" },
    { id: "us50", name: "Echo Summit", highway: "US-50", routeMatch: "US-50" },
    { id: "ca89", name: "Emerald Bay", highway: "CA-89", routeMatch: "SR-89" },
    { id: "ca88", name: "Carson Pass", highway: "CA-88", routeMatch: "SR-88" },
  ];

  app.get("/api/tahoe/routes", async (_req, res) => {
    try {
      const cacheKey = "tahoe-routes";
      const cached = getCached<any>(cacheKey);
      if (cached) return res.json(cached);

      const response = await fetchWithTimeout("https://cwwp2.dot.ca.gov/data/d3/cc/ccStatusD03.json");
      if (!response.ok) throw new Error(`Caltrans CC API returned ${response.status}`);
      const raw = await response.json() as any;
      const allControls = parseChainControls(raw);

      const routes = TAHOE_ROUTES.map((route) => {
        const controls = allControls.filter((c: any) =>
          c.route === route.routeMatch || c.route === route.highway
        );
        const activeControls = controls.filter((c: any) => c.status !== "R-0");
        const worstStatus = activeControls.reduce((worst: string, c: any) => {
          const order: Record<string, number> = { "R-0": 0, "R-1": 1, "R-2": 2, "MAX": 3, "R-3": 4, "HT": 5 };
          return (order[c.status] || 0) > (order[worst] || 0) ? c.status : worst;
        }, "R-0");

        return {
          id: route.id,
          name: route.name,
          highway: route.highway,
          status: worstStatus,
          activeControls: activeControls.length,
          totalControls: controls.length,
          controls: activeControls,
        };
      });

      const result = { routes, lastUpdated: new Date().toISOString() };
      setCache(cacheKey, result, 3 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`Tahoe routes error: ${err.message}`, "tahoe");
      res.status(500).json({ error: "Failed to fetch Tahoe route data" });
    }
  });

  // ============ TAHOE SNOW LEVEL (derived from forecast data) ============
  app.get("/api/tahoe/snow-level", async (_req, res) => {
    try {
      const cacheKey = "tahoe-snow-level";
      const cached = getCached<any>(cacheKey);
      if (cached) return res.json(cached);

      const northPoints = [
        { name: "Donner Summit (8,000 ft)", lat: 39.3177, lon: -120.3288, elevation: 8000 },
        { name: "Truckee (6,000 ft)", lat: 39.3280, lon: -120.1833, elevation: 6000 },
      ];
      const southPoints = [
        { name: "Echo Summit (7,400 ft)", lat: 38.8122, lon: -120.0370, elevation: 7400 },
        { name: "South Lake Tahoe (6,200 ft)", lat: 38.9399, lon: -119.9772, elevation: 6200 },
      ];

      const allPoints = [...northPoints, ...southPoints];
      const forecasts = await fetchForecasts(allPoints);

      const elevationLevels = [8000, 7000, 6000, 5000];
      const makeLevel = (elev: number, forecastData: any[], shore: string) => {
        const closest = forecastData.reduce((best: any, fc: any) => {
          const pt = allPoints.find(p => p.name === fc.location);
          if (!pt) return best;
          const diff = Math.abs(pt.elevation - elev);
          if (!best || diff < best.diff) return { ...fc, diff, elevation: pt.elevation };
          return best;
        }, null);
        const period = closest?.periods?.[0];
        return {
          elevation: elev,
          shore,
          temperature: period?.temperature ?? null,
          temperatureUnit: period?.temperatureUnit ?? "F",
          isSnowing: period?.shortForecast?.toLowerCase().includes("snow") ?? false,
          forecast: period?.shortForecast ?? "No data",
          windSpeed: period?.windSpeed ?? "",
          precipChance: period?.probabilityOfPrecipitation ?? 0,
        };
      };

      const northForecasts = forecasts.filter((f: any) => northPoints.some(p => p.name === f.location));
      const southForecasts = forecasts.filter((f: any) => southPoints.some(p => p.name === f.location));

      const result = {
        north: elevationLevels.map(e => makeLevel(e, northForecasts, "north")),
        south: elevationLevels.map(e => makeLevel(e, southForecasts, "south")),
        lastUpdated: new Date().toISOString(),
      };
      setCache(cacheKey, result, 15 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`Tahoe snow level error: ${err.message}`, "tahoe");
      res.status(500).json({ error: "Failed to fetch snow level data" });
    }
  });

  // ============ SMS SUBSCRIBE (stub endpoint) ============
  app.post("/api/sms/subscribe", async (req, res) => {
    try {
      const { phone, routes } = req.body;
      if (!phone || !routes || !Array.isArray(routes) || routes.length === 0) {
        return res.status(400).json({ error: "Phone number and at least one route are required" });
      }
      const phoneRegex = /^\+?1?\d{10,11}$/;
      if (!phoneRegex.test(phone.replace(/[\s\-\(\)]/g, ""))) {
        return res.status(400).json({ error: "Invalid phone number format" });
      }
      log(`SMS subscription: ${phone} for routes: ${routes.join(", ")}`, "sms");
      res.json({ success: true, message: "Successfully subscribed to alerts" });
    } catch (err: any) {
      log(`SMS subscribe error: ${err.message}`, "sms");
      res.status(500).json({ error: "Failed to subscribe" });
    }
  });

  return httpServer;
}
