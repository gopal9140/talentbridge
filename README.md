# TalentBridge

Internal portal where the BD team manages customer positions and engineers browse and apply.
Stack: React (Vite), Node.js + Express, MySQL 8, Docker Compose.

## Run with Docker (Windows, Docker Desktop)
    docker compose up --build
Open http://localhost:8080  (API on :5000, MySQL on :3307)

## Run without Docker
1. Start MySQL and create database `talentbridge` (root / rootpass, or set DB_* env vars).
2. `cd server && npm install && npm run dev`
3. `cd client && npm install && npm run dev` then open http://localhost:5173

## Demo logins
- BD team: bd@demo.com / bd123
- Engineer: eng@demo.com / eng123 (or register a new engineer)

## API
POST /api/auth/login, /api/auth/register
GET /api/positions?q=  |  POST /api/positions, PUT /api/positions/:id, PATCH /api/positions/:id/status (BD)
POST /api/positions/:id/apply (engineer)  |  GET /api/positions/:id/applications (BD)
