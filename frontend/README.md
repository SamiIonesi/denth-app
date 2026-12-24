# DenTh - frontend

React 18+ (Vite, TypeScript), Tailwind CSS 4, react-router, react-i18next (RO/EN), react-hook-form + zod, TanStack Query.

## Pornire

```bash
npm install
cp .env.example .env     # (PowerShell: copy .env.example .env)
npm run dev              # http://localhost:5173
```

Backend-ul trebuie să ruleze pe `VITE_API_URL` (implicit `http://localhost:3000`), iar în `backend/.env` trebuie ca `FRONTEND_URL=http://localhost:5173`.

## Comenzi

- `npm run dev` - server de dezvoltare
- `npm run build` - verificare TypeScript + build de producție în `dist/`
- `npm run lint` - ESLint

## Structura `src/`

- `lib/` - client API (`api.ts`, refresh automat de token), erori (`errors.ts`), validări (`validation.ts`), hook pentru formulare (`useApiForm.ts`)
- `auth/` - sesiunea utilizatorului (`AuthContext`, `useAuth`, tipuri)
- `i18n/` - texte RO și EN (aceeași structură; TypeScript semnalează o cheie lipsă)
- `components/ui/` - componente de bază (buton, câmpuri, alertă)
- `components/layout/` - `AuthLayout`, `AppShell` (sidebar pe desktop, meniu pe mobil), `navigation.ts`
- `pages/` - ecranele; un modul nou adaugă o intrare în `navigation.ts` și o rută în `App.tsx`
