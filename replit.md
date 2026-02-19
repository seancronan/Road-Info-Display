# Tahoe Conditions - Live Road & Snow Conditions

## Overview

Tahoe Conditions is a Tahoe Basin-focused live road conditions dashboard. It displays real-time chain controls, road closures, snow levels by elevation, weather alerts, and forecasts for the Lake Tahoe area. The app fetches data from Caltrans and NWS (National Weather Service) APIs and presents it in a clean, light-themed, full-width dashboard. Users can subscribe to SMS alerts for road condition changes via Twilio.

The project follows a full-stack TypeScript monorepo pattern with an Express backend serving both API routes and a React single-page application.

## Recent Changes
- **Feb 2026**: Pivoted from multi-state "MountainRoads" to Tahoe-only "Tahoe Conditions"
- **Feb 2026**: Complete UI redesign — light theme, full-width layout, hero section, route cards, snow level tracker
- **Feb 2026**: Added snow level tracker with North/South Shore toggle at 4 elevation bands (8K/7K/6K/5K ft)
- **Feb 2026**: Added Tahoe route status endpoint aggregating 4 key passes (I-80, US-50, CA-89, CA-88)
- **Feb 2026**: Added SMS subscription system with PostgreSQL storage for subscribers
- **Feb 2026**: Removed Colorado and Utah backends, focused on Caltrans Districts 3 & 9
- **Feb 2026**: Switched from dark to light theme with mountain blue primary color

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Monorepo Structure
- `client/` — React frontend (Vite + TypeScript)
- `server/` — Express backend (TypeScript, run with tsx)
- `shared/` — Shared types and database schema (Drizzle ORM + Zod)

### Frontend
- **Framework**: React 18 with TypeScript
- **Bundler**: Vite (dev server on port 5000)
- **Routing**: Single-page app (no client-side routing needed)
- **Main Page**: `client/src/pages/tahoe-conditions.tsx` — full dashboard
- **State/Data Fetching**: TanStack React Query
- **Styling**: Tailwind CSS v4 (using `@tailwindcss/vite` plugin), light theme
- **UI Components**: shadcn/ui (new-york style) with Radix UI primitives in `client/src/components/ui/`
- **Legacy Components**: `client/src/components/dashboard.tsx` — types and utility functions still used
- **Animations**: Framer Motion
- **Fonts**: Inter (body) and Space Grotesk (display), loaded from Google Fonts
- **Path aliases**: `@/` → `client/src/`, `@shared/` → `shared/`, `@assets/` → `attached_assets/`

### Backend
- **Framework**: Express 5 on Node.js
- **Dev runner**: tsx (TypeScript execution without build step)
- **API pattern**: Routes registered in `server/routes.ts`, all API endpoints under `/api/`
- **Data caching**: In-memory cache (`Map`) with TTL for external API responses
- **Database**: PostgreSQL via Drizzle ORM (`server/db.ts` for connection, `server/storage.ts` for CRUD)
- **External data sources**:
  - **Caltrans**: Districts 3 & 9 (chain controls + closures for Tahoe area) — no API key needed
  - **NWS**: Weather alerts and forecasts for Tahoe Basin — no API key needed, requires User-Agent header
- **Static serving**: In production, serves built Vite output from `dist/public/`; in dev, Vite dev server middleware

### API Routes
- `GET /api/ca/chain-controls?district=d3|d9` — Caltrans chain controls
- `GET /api/ca/closures?district=d3|d9` — Caltrans road closures
- `GET /api/tahoe/routes` — Aggregated status of 4 Tahoe passes (I-80, US-50, CA-89, CA-88)
- `GET /api/tahoe/snow-level` — Snow levels at 4 elevations for North/South Shore
- `GET /api/weather/alerts` — NWS weather alerts for Tahoe area
- `GET /api/weather/forecast` — NWS forecasts for 5 Tahoe locations
- `POST /api/sms/subscribe` — Subscribe phone to route alerts
- `POST /api/sms/unsubscribe` — Unsubscribe phone
- `GET /api/sms/status?phone=xxx` — Check subscription status

### Database
- **ORM**: Drizzle ORM with PostgreSQL (node-postgres driver)
- **Schema**: Defined in `shared/schema.ts`
- **Tables**:
  - `users` (id, username, password) — base user table
  - `sms_subscribers` (id, phone, routes[], active, created_at) — SMS alert subscriptions
- **Storage layer**: `server/storage.ts` — `DatabaseStorage` class implementing `IStorage` interface

### Build Process
- **Client build**: Vite builds to `dist/public/`
- **Server build**: esbuild bundles `server/index.ts` to `dist/index.cjs`
- **Dev mode**: `npm run dev` starts Express server with Vite middleware for HMR
- **Production**: `npm run build` then `npm start`

### Key Design Decisions
1. **Tahoe-focused**: Single-page dashboard for Lake Tahoe area only, no multi-state navigation
2. **Light theme**: Clean white/gray background with mountain blue (#2563eb) primary color
3. **In-memory caching**: TTL-based Map cache for external API data (3-15 min depending on data type)
4. **Elevation-based snow tracking**: NWS grid data parsed for 4 elevation bands with North/South Shore toggle
5. **Route aggregation**: Chain controls and closures filtered by highway number for 4 key Tahoe passes
6. **SMS subscriptions**: PostgreSQL-backed subscriber management, ready for Twilio integration

## External Dependencies

### APIs
- **Caltrans CWWP** (`cwwp2.dot.ca.gov/data/d{3,9}`): Chain control stations and road closures
- **National Weather Service** (`api.weather.gov`): Weather alerts, forecasts, and grid data for snow levels

### Environment Variables
- `DATABASE_URL` — PostgreSQL connection string (auto-provisioned)
- `TWILIO_ACCOUNT_SID` — (optional) Twilio account SID for SMS
- `TWILIO_AUTH_TOKEN` — (optional) Twilio auth token for SMS
- `TWILIO_PHONE_NUMBER` — (optional) Twilio phone number for sending SMS

### Key NPM Packages
- `express` v5 — HTTP server
- `drizzle-orm` + `drizzle-kit` — Database ORM
- `pg` — PostgreSQL driver
- `@tanstack/react-query` — Client-side data fetching
- `framer-motion` — Animations
- `zod` + `drizzle-zod` — Runtime validation
