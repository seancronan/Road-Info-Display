import type { Express } from "express";
import { createServer, type Server } from "http";
import { log } from "./index";

const NWS_USER_AGENT = "SierraRoads/1.0 (sierraroads@replit.app)";

const CALTRANS_DISTRICTS: Record<string, { base: string; label: string }> = {
  d3: { base: "https://cwwp2.dot.ca.gov/data/d3", label: "Sierra Nevada (District 3)" },
  d6: { base: "https://cwwp2.dot.ca.gov/data/d6", label: "Southern Sierra (District 6)" },
  d8: { base: "https://cwwp2.dot.ca.gov/data/d8", label: "San Bernardino (District 8)" },
  d9: { base: "https://cwwp2.dot.ca.gov/data/d9", label: "Eastern Sierra (District 9)" },
};

const NWS_REGIONS: Record<string, { points: { name: string; lat: number; lon: number }[]; alertKeywords: string[]; alertStates: string[] }> = {
  california: {
    points: [
      { name: "Donner Pass", lat: 39.3177, lon: -120.3288 },
      { name: "Echo Summit", lat: 38.8122, lon: -120.0370 },
      { name: "Truckee", lat: 39.3280, lon: -120.1833 },
      { name: "Mammoth Lakes", lat: 37.6485, lon: -118.9721 },
      { name: "Big Bear", lat: 34.2439, lon: -116.9114 },
    ],
    alertKeywords: ["sierra", "tahoe", "donner", "truckee", "placer", "nevada county", "el dorado", "alpine", "mammoth", "big bear", "san bernardino mountains", "inyo", "mono"],
    alertStates: ["CA"],
  },
  colorado: {
    points: [
      { name: "Vail Pass", lat: 39.5314, lon: -106.2108 },
      { name: "Eisenhower Tunnel", lat: 39.6781, lon: -105.9111 },
      { name: "Loveland Pass", lat: 39.6636, lon: -105.8783 },
      { name: "Berthoud Pass", lat: 39.7983, lon: -105.7778 },
      { name: "Wolf Creek Pass", lat: 37.4847, lon: -106.7978 },
    ],
    alertKeywords: ["summit county", "eagle county", "clear creek", "grand county", "pitkin", "san miguel", "san juan", "ouray", "gunnison", "routt", "vail", "aspen", "breckenridge", "steamboat", "telluride", "wolf creek"],
    alertStates: ["CO"],
  },
  utah: {
    points: [
      { name: "Little Cottonwood Canyon", lat: 40.5725, lon: -111.7572 },
      { name: "Big Cottonwood Canyon", lat: 40.6283, lon: -111.6739 },
      { name: "Park City", lat: 40.6461, lon: -111.4980 },
      { name: "Provo Canyon", lat: 40.3368, lon: -111.6078 },
    ],
    alertKeywords: ["wasatch", "salt lake", "summit county", "utah county", "cottonwood", "park city", "provo canyon", "weber"],
    alertStates: ["UT"],
  },
};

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

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // ============ CALIFORNIA - CALTRANS CHAIN CONTROLS (per district) ============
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

  // ============ CALIFORNIA - CALTRANS CLOSURES (per district) ============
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

  // Keep legacy endpoints working (redirect to new CA endpoints)
  app.get("/api/chain-controls", async (req, res) => {
    req.query.district = "d3";
    res.redirect(`/api/ca/chain-controls?district=d3`);
  });
  app.get("/api/closures", async (req, res) => {
    res.redirect(`/api/ca/closures?district=d3`);
  });

  // ============ NWS WEATHER ALERTS (by state/region) ============
  app.get("/api/weather/alerts", async (req, res) => {
    try {
      const region = (req.query.region as string) || "california";
      const regionConfig = NWS_REGIONS[region];
      if (!regionConfig) return res.status(400).json({ error: "Invalid region" });

      const cacheKey = `nws-alerts-${region}`;
      const cached = getCached<any>(cacheKey);
      if (cached) return res.json(cached);

      const stateParams = regionConfig.alertStates.map(s => `area=${s}`).join("&");
      const response = await fetchWithTimeout(
        `https://api.weather.gov/alerts/active?${stateParams}`,
        { "User-Agent": NWS_USER_AGENT, "Accept": "application/geo+json" }
      );
      if (!response.ok) throw new Error(`NWS Alerts API returned ${response.status}`);
      const raw = await response.json() as any;

      const alerts = filterAlerts(raw, regionConfig.alertKeywords);
      const result = { alerts, region, lastUpdated: new Date().toISOString() };
      setCache(cacheKey, result, 5 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`NWS alerts error (${req.query.region}): ${err.message}`, "nws");
      res.status(500).json({ error: "Failed to fetch weather alerts" });
    }
  });

  // ============ NWS FORECAST (by region) ============
  app.get("/api/weather/forecast", async (req, res) => {
    try {
      const region = (req.query.region as string) || "california";
      const regionConfig = NWS_REGIONS[region];
      if (!regionConfig) return res.status(400).json({ error: "Invalid region" });

      const cacheKey = `nws-forecast-${region}`;
      const cached = getCached<any>(cacheKey);
      if (cached) return res.json(cached);

      const forecasts = await fetchForecasts(regionConfig.points);
      const result = { forecasts, region, lastUpdated: new Date().toISOString() };
      setCache(cacheKey, result, 15 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`NWS forecast error (${req.query.region}): ${err.message}`, "nws");
      res.status(500).json({ error: "Failed to fetch forecast data" });
    }
  });

  // ============ COLORADO ROAD CONDITIONS ============
  app.get("/api/co/conditions", async (_req, res) => {
    try {
      const cached = getCached<any>("co-conditions");
      if (cached) return res.json(cached);

      const coTripApiKey = process.env.COTRIP_API_KEY;
      if (!coTripApiKey) {
        return res.json({
          conditions: [],
          closures: [],
          tractionLaw: [],
          needsApiKey: true,
          lastUpdated: new Date().toISOString(),
        });
      }

      const response = await fetchWithTimeout(
        `https://data.cotrip.org/api/v1/roadConditions?apiKey=${coTripApiKey}`,
        { "Accept": "application/json" },
        15000
      );
      if (!response.ok) throw new Error(`COtrip API returned ${response.status}`);
      const raw = await response.json() as any;

      const features = raw.features || [];
      const conditions = features.map((f: any) => {
        const props = f.properties || {};
        return {
          id: props.id || `co-${Math.random().toString(36).slice(2)}`,
          route: props.routeName || "",
          segmentName: props.segmentName || "",
          conditions: props.conditions || "Unknown",
          travelImpact: props.travelImpact || "",
          startMileMarker: props.startMileMarker || "",
          endMileMarker: props.endMileMarker || "",
          lastUpdated: props.lastUpdated || "",
        };
      }).filter((c: any) => c.conditions !== "Dry" && c.conditions !== "Unknown");

      const result = { conditions, lastUpdated: new Date().toISOString() };
      setCache("co-conditions", result, 5 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`CO conditions error: ${err.message}`, "cotrip");
      res.status(500).json({ error: "Failed to fetch Colorado road conditions" });
    }
  });

  // ============ UTAH ROAD CONDITIONS (UDOT API v2) ============
  app.get("/api/ut/conditions", async (_req, res) => {
    try {
      const cached = getCached<any>("ut-conditions");
      if (cached) return res.json(cached);

      const udotApiKey = process.env.UDOT_API_KEY;
      if (!udotApiKey) {
        return res.json({
          events: [],
          alerts: [],
          roadConditions: [],
          mountainPasses: [],
          needsApiKey: true,
          lastUpdated: new Date().toISOString(),
        });
      }

      const UDOT_BASE = "https://www.udottraffic.utah.gov/api/v2/get";

      const [eventsRes, alertsRes, roadCondRes, passesRes] = await Promise.allSettled([
        fetchWithTimeout(`${UDOT_BASE}/event?key=${udotApiKey}&format=json`, { "Accept": "application/json" }, 15000),
        fetchWithTimeout(`${UDOT_BASE}/alerts?key=${udotApiKey}&format=json`, { "Accept": "application/json" }, 15000),
        fetchWithTimeout(`${UDOT_BASE}/roadconditions?key=${udotApiKey}&format=json`, { "Accept": "application/json" }, 15000),
        fetchWithTimeout(`${UDOT_BASE}/mountainpasses?key=${udotApiKey}&format=json`, { "Accept": "application/json" }, 15000),
      ]);

      const mountainRoutes = ["sr-210", "sr 210", "little cottonwood", "big cottonwood", "sr-190", "sr 190", "us-189", "us 189", "provo canyon", "i-80", "i 80", "parley", "us-40", "us 40", "sr-224", "sr 224", "sr-248", "sr 248", "i-15", "i 15"];

      let events: any[] = [];
      if (eventsRes.status === "fulfilled" && eventsRes.value.ok) {
        const raw = await eventsRes.value.json() as any;
        events = (Array.isArray(raw) ? raw : [])
          .map((evt: any) => ({
            id: evt.ID || `ut-${Math.random().toString(36).slice(2)}`,
            organization: evt.Organization || "",
            roadwayName: evt.RoadwayName || "",
            direction: evt.DirectionOfTravel || "",
            description: evt.Description || "",
            reported: evt.Reported ? new Date(evt.Reported * 1000).toISOString() : "",
            lastUpdated: evt.LastUpdated ? new Date(evt.LastUpdated * 1000).toISOString() : "",
            startDate: evt.StartDate ? new Date(evt.StartDate * 1000).toISOString() : "",
            plannedEndDate: evt.PlannedEndDate ? new Date(evt.PlannedEndDate * 1000).toISOString() : "",
            lanesAffected: evt.LanesAffected || "",
            latitude: evt.Latitude || 0,
            longitude: evt.Longitude || 0,
            eventType: evt.EventType || "",
            eventSubType: evt.EventSubType || "",
            isFullClosure: evt.IsFullClosure || false,
            severity: evt.Severity || "",
            comment: evt.Comment || "",
            name: evt.Name || "",
            eventCategory: evt.EventCategory || "",
            location: evt.Location || "",
            county: evt.County || "",
            mpStart: evt.MPStart || "",
            mpEnd: evt.MPEnd || "",
          }))
          .filter((evt: any) => {
            const t = evt.eventType.toLowerCase();
            if (t.includes("closure") || t.includes("accident") || t.includes("incident")) return true;
            if (t.includes("roadwork")) {
              const route = (evt.roadwayName + " " + evt.location + " " + evt.description).toLowerCase();
              return mountainRoutes.some(mr => route.includes(mr));
            }
            return false;
          });
      }

      let alerts: any[] = [];
      if (alertsRes.status === "fulfilled" && alertsRes.value.ok) {
        const raw = await alertsRes.value.json() as any;
        alerts = (Array.isArray(raw) ? raw : []).map((a: any) => ({
          id: a.Id || `ut-alert-${Math.random().toString(36).slice(2)}`,
          message: a.Message || "",
          notes: a.Notes || "",
          startTime: a.StartTime ? new Date(a.StartTime * 1000).toISOString() : "",
          endTime: a.EndTime ? new Date(a.EndTime * 1000).toISOString() : "",
          regions: a.Regions || [],
          highImportance: a.HighImportance || false,
        }));
      }

      let roadConditions: any[] = [];
      if (roadCondRes.status === "fulfilled" && roadCondRes.value.ok) {
        const raw = await roadCondRes.value.json() as any;
        roadConditions = (Array.isArray(raw) ? raw : [])
          .map((rc: any) => ({
            id: rc.Id || `ut-rc-${Math.random().toString(36).slice(2)}`,
            roadCondition: rc.RoadCondition || "",
            weatherCondition: rc.WeatherCondition || "",
            restriction: rc.Restriction || "",
            roadwayName: rc.RoadwayName || "",
            lastUpdated: rc.LastUpdated ? new Date(rc.LastUpdated * 1000).toISOString() : "",
          }))
          .filter((rc: any) => rc.roadCondition.toLowerCase() !== "dry" && rc.roadCondition !== "");
      }

      let mountainPasses: any[] = [];
      if (passesRes.status === "fulfilled" && passesRes.value.ok) {
        const raw = await passesRes.value.json() as any;
        mountainPasses = (Array.isArray(raw) ? raw : []).map((mp: any) => ({
          id: mp.Id || `ut-mp-${Math.random().toString(36).slice(2)}`,
          name: mp.Name || "",
          roadway: mp.Roadway || "",
          maxElevation: mp.MaxElevation || 0,
          mountainPassId: mp.MountainPassId || "",
          seasonalInfo: (mp.SeasonalInfo || []).map((si: any) => ({
            seasonalClosureDescription: si.SeasonalClosureDescription || "",
            seasonalClosureStatus: si.SeasonalClosureStatus || "",
          })),
          stationName: mp.StationName || "",
          airTemperature: mp.AirTemperature ?? null,
          windDirection: mp.WindDirection || "",
          windSpeed: mp.WindSpeed ?? null,
          windGust: mp.WindGust ?? null,
          surfaceTemp: mp.SurfaceTemp ?? null,
          surfaceStatus: mp.SurfaceStatus || "",
          visibility: mp.Visibility || "",
          forecasts: mp.Forecasts || [],
        }));
      }

      const result = {
        events,
        alerts,
        roadConditions,
        mountainPasses,
        needsApiKey: false,
        lastUpdated: new Date().toISOString(),
      };
      setCache("ut-conditions", result, 5 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`UT conditions error: ${err.message}`, "udot");
      res.status(500).json({ error: "Failed to fetch Utah road conditions" });
    }
  });

  return httpServer;
}
