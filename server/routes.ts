import type { Express } from "express";
import { createServer, type Server } from "http";
import { log } from "./index";

const NWS_USER_AGENT = "SierraRoads/1.0 (sierraroads@replit.app)";
const CALTRANS_BASE = "https://cwwp2.dot.ca.gov/data/d3";

const SIERRA_POINTS = [
  { name: "Donner Pass", lat: 39.3177, lon: -120.3288, office: "REV" },
  { name: "Echo Summit", lat: 38.8122, lon: -120.0370, office: "REV" },
  { name: "Truckee", lat: 39.3280, lon: -120.1833, office: "REV" },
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

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // ============ CHAIN CONTROLS ============
  app.get("/api/chain-controls", async (_req, res) => {
    try {
      const cached = getCached<any>("chain-controls");
      if (cached) return res.json(cached);

      const response = await fetchWithTimeout(`${CALTRANS_BASE}/cc/ccStatusD03.json`);
      if (!response.ok) throw new Error(`Caltrans CC API returned ${response.status}`);
      const raw = await response.json() as any;

      const controls = (raw.data || []).map((item: any) => {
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

      const result = { controls, lastUpdated: new Date().toISOString() };
      setCache("chain-controls", result, 3 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`Chain controls error: ${err.message}`, "caltrans");
      res.status(500).json({ error: "Failed to fetch chain control data" });
    }
  });

  // ============ LANE/FULL CLOSURES ============
  app.get("/api/closures", async (_req, res) => {
    try {
      const cached = getCached<any>("closures");
      if (cached) return res.json(cached);

      const response = await fetchWithTimeout(`${CALTRANS_BASE}/lcs/lcsStatusD03.json`);
      if (!response.ok) throw new Error(`Caltrans LCS API returned ${response.status}`);
      const raw = await response.json() as any;

      const now = Date.now();
      const closures = (raw.data || []).map((item: any) => {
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
      }).filter((c: any) => {
        if (!c.route) return false;
        return true;
      });

      const result = { closures, lastUpdated: new Date().toISOString() };
      setCache("closures", result, 5 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`Closures error: ${err.message}`, "caltrans");
      res.status(500).json({ error: "Failed to fetch closure data" });
    }
  });

  // ============ CCTV CAMERAS ============
  app.get("/api/cameras", async (_req, res) => {
    try {
      const cached = getCached<any>("cameras");
      if (cached) return res.json(cached);

      const response = await fetchWithTimeout(`${CALTRANS_BASE}/cctv/cctvStatusD03.json`);
      if (!response.ok) throw new Error(`Caltrans CCTV API returned ${response.status}`);
      const raw = await response.json() as any;

      const sierraRoutes = ["I-80", "US-50", "SR-89", "SR-267", "SR-28", "SR-88", "SR-20"];
      const sierraCounties = ["Placer", "Nevada", "El Dorado", "Alpine", "Sierra", "Plumas"];

      const cameras = (raw.data || [])
        .map((item: any) => {
          const cam = item.cctv;
          const loc = cam.location;
          return {
            id: cam.index,
            name: loc?.locationName || "",
            nearbyPlace: loc?.nearbyPlace || "",
            county: loc?.county || "",
            route: loc?.route || "",
            direction: loc?.direction || "",
            elevation: loc?.elevation || "",
            latitude: loc?.latitude || "",
            longitude: loc?.longitude || "",
            inService: cam.inService === "true",
            imageUrl: cam.imageData?.static?.currentImageURL || "",
            streamUrl: cam.imageData?.streamingVideoURL || "",
          };
        })
        .filter((cam: any) => {
          if (!cam.inService || !cam.imageUrl) return false;
          const matchRoute = sierraRoutes.some(r => cam.route.includes(r.replace("I-", "").replace("US-", "").replace("SR-", "")));
          const matchCounty = sierraCounties.includes(cam.county);
          const highElevation = parseInt(cam.elevation) > 2000;
          return matchCounty || (matchRoute && highElevation);
        });

      const result = { cameras, lastUpdated: new Date().toISOString() };
      setCache("cameras", result, 2 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`Cameras error: ${err.message}`, "caltrans");
      res.status(500).json({ error: "Failed to fetch camera data" });
    }
  });

  // ============ NWS WEATHER ALERTS ============
  app.get("/api/weather/alerts", async (_req, res) => {
    try {
      const cached = getCached<any>("nws-alerts");
      if (cached) return res.json(cached);

      const response = await fetchWithTimeout(
        "https://api.weather.gov/alerts/active?area=CA",
        { "User-Agent": NWS_USER_AGENT, "Accept": "application/geo+json" }
      );
      if (!response.ok) throw new Error(`NWS Alerts API returned ${response.status}`);
      const raw = await response.json() as any;

      const sierraZoneKeywords = ["sierra", "tahoe", "donner", "truckee", "placer", "nevada county", "el dorado", "alpine"];
      const winterEvents = ["Winter Storm", "Winter Weather", "Blizzard", "Avalanche", "Wind Chill", "Freeze", "Ice Storm", "Heavy Snow"];

      const alerts = (raw.features || [])
        .filter((f: any) => {
          const props = f.properties;
          const areaDesc = (props.areaDesc || "").toLowerCase();
          const headline = (props.headline || "").toLowerCase();
          const event = props.event || "";
          const isSierra = sierraZoneKeywords.some(k => areaDesc.includes(k) || headline.includes(k));
          const isWinter = winterEvents.some(e => event.includes(e));
          return isSierra || isWinter;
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

      const result = { alerts, lastUpdated: new Date().toISOString() };
      setCache("nws-alerts", result, 5 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`NWS alerts error: ${err.message}`, "nws");
      res.status(500).json({ error: "Failed to fetch weather alerts" });
    }
  });

  // ============ NWS FORECAST (SNOW BY ELEVATION) ============
  app.get("/api/weather/forecast", async (_req, res) => {
    try {
      const cached = getCached<any>("nws-forecast");
      if (cached) return res.json(cached);

      const forecasts = await Promise.allSettled(
        SIERRA_POINTS.map(async (pt) => {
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

      const successfulForecasts = forecasts
        .filter((r): r is PromiseFulfilledResult<any> => r.status === "fulfilled")
        .map(r => r.value);

      const result = { forecasts: successfulForecasts, lastUpdated: new Date().toISOString() };
      setCache("nws-forecast", result, 15 * 60 * 1000);
      res.json(result);
    } catch (err: any) {
      log(`NWS forecast error: ${err.message}`, "nws");
      res.status(500).json({ error: "Failed to fetch forecast data" });
    }
  });

  // ============ COMBINED OVERVIEW ============
  app.get("/api/overview", async (_req, res) => {
    try {
      const [ccRes, alertRes] = await Promise.allSettled([
        fetchWithTimeout(`${CALTRANS_BASE}/cc/ccStatusD03.json`).then(r => r.json()),
        fetchWithTimeout("https://api.weather.gov/alerts/active?area=CA", {
          "User-Agent": NWS_USER_AGENT,
          "Accept": "application/geo+json"
        }).then(r => r.json()),
      ]);

      const chainData = ccRes.status === "fulfilled" ? ccRes.value : { data: [] };
      const alertData = alertRes.status === "fulfilled" ? alertRes.value : { features: [] };

      const activeChains = (chainData.data || []).filter((item: any) => {
        const status = item.cc?.statusData?.status || "R-0";
        return status !== "R-0";
      }).length;

      const totalChainPoints = (chainData.data || []).length;

      const sierraZoneKeywords = ["sierra", "tahoe", "donner", "truckee", "placer", "nevada county", "el dorado", "alpine"];
      const activeAlerts = (alertData.features || []).filter((f: any) => {
        const areaDesc = (f.properties?.areaDesc || "").toLowerCase();
        const headline = (f.properties?.headline || "").toLowerCase();
        return sierraZoneKeywords.some(k => areaDesc.includes(k) || headline.includes(k));
      }).length;

      res.json({
        activeChainControls: activeChains,
        totalChainPoints,
        activeWeatherAlerts: activeAlerts,
        lastUpdated: new Date().toISOString(),
      });
    } catch (err: any) {
      log(`Overview error: ${err.message}`, "api");
      res.status(500).json({ error: "Failed to fetch overview data" });
    }
  });

  // ============ CAMERA IMAGE PROXY ============
  app.get("/api/camera-image", async (req, res) => {
    try {
      const imageUrl = req.query.url as string;
      if (!imageUrl || !imageUrl.startsWith("https://cwwp2.dot.ca.gov/")) {
        return res.status(400).json({ error: "Invalid image URL" });
      }

      const response = await fetchWithTimeout(imageUrl);
      if (!response.ok) throw new Error(`Image fetch returned ${response.status}`);

      const contentType = response.headers.get("content-type") || "image/jpeg";
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=60");

      const buffer = await response.arrayBuffer();
      res.send(Buffer.from(buffer));
    } catch (err: any) {
      log(`Camera image proxy error: ${err.message}`, "proxy");
      res.status(500).json({ error: "Failed to fetch camera image" });
    }
  });

  return httpServer;
}
