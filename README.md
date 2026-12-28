# DenTh

Web application for the digital management of services provided by Dentalis dental clinic.

## Tech Stack
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS
- **Backend:** NestJS (TypeScript)
- **Database:** PostgreSQL + Prisma ORM
- **Real-time:** WebSockets (Socket.IO)

## Project Structure
- `/frontend` — React application
- `/backend` — NestJS API
- `/docs` — additional documentation, diagrams
## Teste si CI
La fiecare push si Pull Request pe `master` / `develop`, GitHub Actions (`.github/workflows/ci.yml`) ruleaza:
- **Backend:** lint, build, teste unitare (`npm test`) si scenarii end-to-end (`npm run test:scenarios`).
- **Frontend:** lint, verificare de tipuri si build.

Scenariile (`backend/test/scenarios/`) pornesc API-ul real pe o baza PostgreSQL noua pentru fiecare fisier, aplica toate migratiile, creeaza contul de admin si ruleaza fluxurile: pacient, intre clinici, administrare, chat si notificari in timp real (Socket.IO), lista de asteptare si webhook-ul Stripe.

Local (cu un PostgreSQL pornit, de exemplu din `docker-compose`):
```
cd backend
npm run build
DATABASE_URL=postgresql://utilizator:parola@localhost:5432/postgres npm run test:scenarios
```
Rolul din `DATABASE_URL` are nevoie de permisiunea CREATEDB; scenariile isi creeaza si sterg singure bazele `denth_scn_*`.

Deploy-ul ramane automat: Render (backend) si Netlify (frontend) reconstruiesc la fiecare push pe `master`.
