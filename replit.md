# Sierra Roads - Traffic & Conditions

## Overview

Sierra Roads is a live road conditions dashboard for the Sierra Nevada region. It displays real-time chain controls, road closures, traffic cameras, and weather data for mountain passes and highways. The app fetches data from Caltrans and NWS (National Weather Service) APIs and presents it in a dark-themed, mobile-friendly dashboard.

The project follows a full-stack TypeScript monorepo pattern with an Express backend serving both API routes and a React single-page application.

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
- **State/Data Fetching**: TanStack React Query
- **Styling**: Tailwind CSS v4 (using `@tailwindcss/vite` plugin), dark mode by default (class `dark` on `<html>`)
- **UI Components**: shadcn/ui (new-york style) with Radix UI primitives. Components live in `client/src/components/ui/`
- **Animations**: Framer Motion
- **Fonts**: Inter (body) and Space Grotesk (display), loaded from Google Fonts
- **Path aliases**: `@/` → `client/src/`, `@shared/` → `shared/`, `@assets/` → `attached_assets/`

### Backend
- **Framework**: Express 5 on Node.js
- **Dev runner**: tsx (TypeScript execution without build step)
- **API pattern**: Routes registered in `server/routes.ts`, all API endpoints under `/api/`
- **Data caching**: In-memory cache (`Map`) with TTL for external API responses to reduce upstream calls
- **External data sources**: Caltrans District 3 data feeds and NWS weather API
- **Static serving**: In production, serves built Vite output from `dist/public/`; in dev, Vite dev server middleware handles client assets with HMR

### Database
- **ORM**: Drizzle ORM with PostgreSQL dialect
- **Schema**: Defined in `shared/schema.ts` using Drizzle's `pgTable`
- **Validation**: drizzle-zod for generating Zod schemas from table definitions
- **Current schema**: Simple `users` table (id, username, password). The database is minimal — the app primarily serves as a proxy/dashboard for external APIs.
- **Storage layer**: `server/storage.ts` defines an `IStorage` interface with a `MemStorage` in-memory implementation currently in use. Can be swapped to a database-backed implementation.
- **Migrations**: Use `drizzle-kit push` via `npm run db:push`. Config in `drizzle.config.ts` requires `DATABASE_URL` env var.

### Build Process
- **Client build**: Vite builds to `dist/public/`
- **Server build**: esbuild bundles `server/index.ts` to `dist/index.cjs` (CommonJS for production). Key dependencies are bundled (not externalized) to reduce cold start syscalls.
- **Dev mode**: `npm run dev` starts the Express server with Vite middleware for HMR
- **Production**: `npm run build` then `npm start`

### Key Design Decisions
1. **In-memory caching over database caching**: Road condition data is ephemeral and fetched from external APIs. A simple TTL-based Map cache avoids database overhead for frequently changing data.
2. **MemStorage for users**: Currently uses in-memory storage instead of PostgreSQL. The Drizzle schema is ready for database migration when needed.
3. **Dark mode only**: The app targets a utilitarian dark theme with high contrast, amber/yellow primary colors suited for alert/warning information display.
4. **No authentication currently**: The user schema exists but no auth routes are implemented yet.

## External Dependencies

### APIs
- **Caltrans District 3** (`cwwp2.dot.ca.gov/data/d3`): Chain control stations, road closures, and traffic camera data for Sierra Nevada highways
- **National Weather Service** (`api.weather.gov`): Weather forecasts and conditions for Sierra locations (Donner Pass, Echo Summit, Truckee). Requires User-Agent header: `SierraRoads/1.0`

### Database
- **PostgreSQL**: Required via `DATABASE_URL` environment variable. Used with Drizzle ORM for schema management and queries.

### Key NPM Packages
- `express` v5 — HTTP server
- `drizzle-orm` + `drizzle-kit` — Database ORM and migration tooling
- `@tanstack/react-query` — Client-side server state management
- `framer-motion` — Page animations
- `wouter` — Client-side routing
- `connect-pg-simple` — PostgreSQL session store (available but not currently wired)
- `zod` + `drizzle-zod` — Runtime validation