# MountainRoads - Live Road Conditions

## Overview

MountainRoads is a multi-state live road conditions dashboard for mountain highways and ski corridors. It displays real-time chain controls, road closures, weather alerts, and snow forecasts for California, Colorado, and Utah. The app fetches data from Caltrans, COtrip (Colorado DOT), UDOT, and NWS (National Weather Service) APIs and presents it in a dark-themed, mobile-friendly dashboard.

The project follows a full-stack TypeScript monorepo pattern with an Express backend serving both API routes and a React single-page application.

## Recent Changes
- **Feb 2026**: Expanded from California-only ("SierraRoads") to multi-state "MountainRoads" covering CA, CO, UT
- **Feb 2026**: Added state selector landing page with routing to individual state dashboards
- **Feb 2026**: California expanded from District 3 only to Districts 3, 6, 8, 9 (Sierra, Southern Sierra, San Bernardino, Eastern Sierra)
- **Feb 2026**: Added Colorado backend (COtrip API, requires COTRIP_API_KEY) and Utah backend (UDOT 511 API, requires UDOT_API_KEY)
- **Feb 2026**: Removed cameras tab/section per user request
- **Feb 2026**: Reusable dashboard components extracted to `client/src/components/dashboard.tsx`

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Monorepo Structure
- `client/` — React frontend (Vite + TypeScript)
- `server/` — Express backend (TypeScript, run with tsx)
- `shared/` — Shared types and database schema (Drizzle ORM + Zod)
- `migrations/` — Drizzle database migrations

### Frontend
- **Framework**: React 18 with TypeScript
- **Bundler**: Vite (dev server on port 5000)
- **Routing**: Wouter (lightweight client-side router)
  - `/` — State selector (home page)
  - `/california` — California dashboard (multi-district)
  - `/colorado` — Colorado dashboard
  - `/utah` — Utah dashboard
- **State/Data Fetching**: TanStack React Query
- **Styling**: Tailwind CSS v4 (using `@tailwindcss/vite` plugin), dark mode by default (class `dark` on `<html>`)
- **UI Components**: shadcn/ui (new-york style) with Radix UI primitives. Components live in `client/src/components/ui/`
- **Reusable Dashboard Components**: `client/src/components/dashboard.tsx` — shared StatusCards, ChainControlsList, WeatherAlertsSection, ForecastSection, ClosuresSection, AlertCard, ForecastCard, ClosureCard, ApiKeyNotice
- **Animations**: Framer Motion
- **Fonts**: Inter (body) and Space Grotesk (display), loaded from Google Fonts
- **Path aliases**: `@/` → `client/src/`, `@shared/` → `shared/`, `@assets/` → `attached_assets/`

### Backend
- **Framework**: Express 5 on Node.js
- **Dev runner**: tsx (TypeScript execution without build step)
- **API pattern**: Routes registered in `server/routes.ts`, all API endpoints under `/api/`
- **Data caching**: In-memory cache (`Map`) with TTL for external API responses to reduce upstream calls
- **External data sources**:
  - **California**: Caltrans CWWP Districts 3, 6, 8, 9 (chain controls + closures) — no API key needed
  - **Colorado**: COtrip API (road conditions) — requires `COTRIP_API_KEY` env var
  - **Utah**: UDOT 511 API (road events) — requires `UDOT_API_KEY` env var
  - **Weather**: NWS weather API for alerts and forecasts (all states) — no API key needed, requires User-Agent header
- **Static serving**: In production, serves built Vite output from `dist/public/`; in dev, Vite dev server middleware handles client assets with HMR

### API Routes
- `GET /api/ca/chain-controls?district=d3|d6|d8|d9` — California chain controls by district
- `GET /api/ca/closures?district=d3|d6|d8|d9` — California road closures by district
- `GET /api/co/conditions` — Colorado road conditions (requires COTRIP_API_KEY)
- `GET /api/ut/conditions` — Utah road events (requires UDOT_API_KEY)
- `GET /api/weather/alerts?region=california|colorado|utah` — NWS weather alerts by region
- `GET /api/weather/forecast?region=california|colorado|utah` — NWS forecasts by region

### Database
- **ORM**: Drizzle ORM with PostgreSQL dialect
- **Schema**: Defined in `shared/schema.ts` using Drizzle's `pgTable`
- **Current schema**: Simple `users` table (id, username, password). The database is minimal — the app primarily serves as a proxy/dashboard for external APIs.
- **Storage layer**: `server/storage.ts` defines an `IStorage` interface with a `MemStorage` in-memory implementation currently in use.

### Build Process
- **Client build**: Vite builds to `dist/public/`
- **Server build**: esbuild bundles `server/index.ts` to `dist/index.cjs` (CommonJS for production)
- **Dev mode**: `npm run dev` starts the Express server with Vite middleware for HMR
- **Production**: `npm run build` then `npm start`

### Key Design Decisions
1. **In-memory caching over database caching**: Road condition data is ephemeral and fetched from external APIs. A simple TTL-based Map cache avoids database overhead for frequently changing data.
2. **Multi-state architecture**: Each state has its own page and backend routes. Reusable UI components in `dashboard.tsx` minimize code duplication.
3. **Graceful API key handling**: Colorado and Utah dashboards show weather data (from NWS, no key needed) even without DOT API keys. An ApiKeyNotice component guides users to sign up.
4. **Dark mode only**: The app targets a utilitarian dark theme with high contrast, amber/yellow primary colors suited for alert/warning information display.
5. **District-based California data**: Instead of one monolithic California endpoint, data is fetched per-district for faster responses and more targeted caching.

## External Dependencies

### APIs
- **Caltrans CWWP** (`cwwp2.dot.ca.gov/data/d{3,6,8,9}`): Chain control stations and road closures for California mountain highways
- **COtrip** (`data.cotrip.org`): Colorado road conditions, traction/chain law status — requires free API key from manage-api.cotrip.org
- **UDOT Traffic API v2** (`www.udottraffic.utah.gov/api/v2/get/`): Utah road events, alerts, road conditions, mountain passes — requires free API key from prod-ut.ibi511.com/developers/doc
- **National Weather Service** (`api.weather.gov`): Weather alerts and forecasts for all states. Requires User-Agent header: `SierraRoads/1.0`

### Environment Variables
- `COTRIP_API_KEY` — (optional) Colorado DOT API key for road conditions
- `UDOT_API_KEY` — (optional) Utah DOT API key for road events
- `DATABASE_URL` — PostgreSQL connection string (for Drizzle ORM)

### Key NPM Packages
- `express` v5 — HTTP server
- `drizzle-orm` + `drizzle-kit` — Database ORM and migration tooling
- `@tanstack/react-query` — Client-side server state management
- `framer-motion` — Page animations
- `wouter` — Client-side routing
- `zod` + `drizzle-zod` — Runtime validation
