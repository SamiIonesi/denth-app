# DenTh - Ghid de deploy gratuit (Neon + Render + Netlify + Brevo)

Rezultat: o adresa web (`https://denth.netlify.app`) la care te inregistrezi, primesti emailuri cu linkuri si testezi aplicatia de pe orice dispozitiv. Backend-ul ruleaza la `https://denth-api.onrender.com`.

Stare: deploy realizat si verificat pe 26.12.2026 (login admin reusit).

Nu scrie NICIODATA parole, chei sau secrete in chat sau in Git. Le introduci doar in panourile serviciilor.

## 0. Ce trebuie sa stii
- Render gratuit blocheaza porturile SMTP (465/587), deci Gmail prin SMTP nu merge acolo. Emailul pleaca prin API (Brevo), pe HTTPS.
- Render gratuit adoarme serverul dupa ~15 minute fara trafic; prima cerere dupa pauza dureaza cam un minut.
- Documentele medicale (radiografii, retete) se salveaza pe discul serverului, care pe Render gratuit se sterge la fiecare repornire. Pentru teste e ok; pentru folosire reala trebuie stocare externa (pas ulterior).
- Linkurile din email arata catre `FRONTEND_URL`. Daca il schimbi, linkurile vechi nu mai merg.

## 1. Baza de date (Neon)
1. Cont pe neon.tech (login cu GitHub). Creeaza un proiect, regiunea AWS Europe Central 1 (Frankfurt).
2. La intrebarea "what else does your app need?" alege **Just Postgres for now** (autentificarea, WebSocket-ul si documentele sunt deja in backend; Better Auth, Functions, Realtime si Object storage de la Neon nu sunt necesare).
3. Alege "Just give me the connection strings" (nu promptul pentru asistent AI) si copiaza stringul. Neon il da implicit in varianta "pooled"; trebuie ajustat in notepad:
   - sterge `-pooler` din host (`ep-...-pooler.c-9...` devine `ep-....c-9...`);
   - sterge `&channel_binding=require` de la final, ramane doar `?sslmode=require`.
   Forma finala: `postgresql://neondb_owner:PAROLA@ep-xxxx.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require`
   (Alternativ: in Connect dezactiveaza "Connection pooling" si primesti varianta directa.) Migratiile Prisma au nevoie de conexiunea directa.
4. Daca parola a ajuns vreodata intr-un chat, un commit sau o captura: Neon > Roles > `neondb_owner` > Reset password, apoi actualizeaza `DATABASE_URL` in Render (vezi sectiunea 7).

## 2. Email (Brevo)
1. Cont pe brevo.com. In pagina de alegere a planului nu alege niciun plan platit; planul Free exista (link la finalul paginii sau mergi direct la `app.brevo.com`). In asistentul de inceput alege "Send emails from my app or website" si "I'm not using any platform yet".
2. Settings > Senders, domains, IPs > Add a sender: nume `DenTh`, adresa ta Gmail; confirma emailul primit. Avertismentul "Freemail domain is not recommended" nu blocheaza trimiterea, dar emailurile pot ajunge in Spam.
3. Settings > SMTP & API > fila **API keys & MCP** (nu fila SMTP) > Generate a new API key: nume `denth-render`, Access **Restricted**, la **Transactional email** alege **All**, restul pe None. Cheia se vede o singura data; o pastrezi pentru pasul 3.
4. Atentie: emailurile trimise "de la" o adresa Gmail prin Brevo pot ajunge in Spam. Verifica Spam la primul test. Alternativa pentru teste doar catre adresa ta: Resend (`RESEND_API_KEY`, `EMAIL_FROM=DenTh <onboarding@resend.dev>`).

## 3. Backend (Render)
1. Cont pe render.com (login cu GitHub).
2. Dashboard > **+ New** (sus, dreapta) > **Blueprint** > alege repo-ul `denth-app` (daca nu apare: Configure account). Blueprint Name: `denth_app`, Branch: `master`, Blueprint Path: gol. Render citeste `render.yaml`.
3. Cand cere valorile, completeaza (lipite direct in campuri, niciodata in chat):
   - `DATABASE_URL` = stringul de la Neon, ajustat ca la pasul 1 (fara `-pooler`, fara `channel_binding`)
   - `FRONTEND_URL` = `https://denth.netlify.app` (fara `/` la final; daca numele site-ului Netlify difera, pune adresa reala)
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD` = contul tau de admin (parola lunga, unica, minim 8 caractere). Emailul trebuie sa fie o adresa pe care o controlezi (ex. alias `nume+admin@gmail.com`), altfel altcineva ar putea prelua contul prin "Parola uitata". Seed-ul creeaza adminul doar daca emailul nu exista; schimbarea ulterioara a `ADMIN_EMAIL` creeaza un al doilea admin, iar `ADMIN_PASSWORD` nu schimba parola unui cont existent (foloseste schimbarea de parola din aplicatie)
   - `EMAIL_FROM` = `DenTh <adresa-verificata-in-Brevo>`
   - `BREVO_API_KEY` = cheia Brevo
   Secretele JWT le genereaza Render singur. Planul serviciului: **Free**.
4. Apasa Deploy Blueprint; primul build dureaza ~2 minute. Adresa backend-ului este `https://denth-api.onrender.com`. Verifica `.../health` (trebuie sa raspunda `{"status":"ok","database":"up"}`). Jurnalul build-ului (Logs) trebuie sa contina spre final `Admin created: ...` sau `Admin already exists: ...`.
5. Swagger este pornit temporar la `.../docs` (`ENABLE_DOCS=true`), ca sa poti trimite invitatii de medic pana exista panoul de administrare.

## 4. Frontend (Netlify)
1. Netlify > Projects > Add new project > Import an existing project > GitHub > repo-ul `denth-app`.
2. Project name: `denth` (determina adresa `denth.netlify.app`). Branch: `master`. **Base directory: `frontend`** (campul vine gol si trebuie completat manual). Build command: `npm run build`. Publish directory: `dist`. Functions directory: neschimbat.
3. La Environment variables adauga `VITE_API_URL` = `https://denth-api.onrender.com` (fara `/` la final). Variabilele `VITE_` se aplica doar la build: daca le adaugi sau le schimbi dupa deploy, fa Deploys > Trigger deploy > Clear cache and deploy site.
4. Deploy (1-2 minute). Verifica ca `FRONTEND_URL` din Render este exact adresa site-ului (fara `/` la final); daca il schimbi, serviciul se reporneste.

## 5. Test
1. Deschide adresa Netlify (prima data asteapta ~1 minut pentru backend).
2. Inregistreaza un pacient, deschide emailul, apasa linkul de confirmare, intra in cont.
3. Intra cu contul de admin, creeaza invitatia de medic din `.../docs`: `POST /auth/login` cu emailul si parola de admin, copiaza `accessToken`, apasa Authorize si lipeste-l, apoi `POST /invitations` cu `{"email":"adresa-medicului","role":"DOCTOR","clinicId":1}`. Activeaza contul din email.
4. Ca medic seteaza programul la `/availability`; ca pacient fa o programare la `/book`.

## 6. Probleme intalnite si solutii
- **Login: "Something went wrong. Try again."** (nu "parola gresita"): serverul a raspuns cu o eroare. Deschide Render > denth-api > Logs si cauta eroarea. Cauza intalnita: `"expiresIn" should be a number of seconds`, pentru ca `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` nu erau setate pe Render. Corectat in cod (valori implicite 900 s si 604800 s, commit "fix(auth): default token lifetimes").
- **Diagnostic rapid in browser:** F12 > Network > Fetch/XHR, apasa Sign in, deschide cererea `login` si citeste Status si Response. "CORS error" / failed: `FRONTEND_URL` nu coincide cu adresa site-ului. 404 sau cerere catre localhost: `VITE_API_URL` lipseste (si fa rebuild). 500: vezi Logs in Render.
- **Prima cerere dureaza ~1 minut:** serverul gratuit Render adoarme dupa inactivitate; e normal.
- **Gmail prin SMTP nu merge pe Render gratuit** (porturi blocate); de aceea emailul pleaca prin API Brevo.

## 7. Operatii ulterioare
- **Schimbare parola Neon:** Neon > Roles > `neondb_owner` > Reset password; construieste stringul nou (fara `-pooler`, fara `channel_binding`); Render > denth-api > Environment > `DATABASE_URL` > Edit > Save, rebuild, and deploy; verifica `.../health`.
- **Schimbare variabila de mediu in Render:** Environment > Edit > Save, rebuild, and deploy (serviciul reporneste singur).
- **Deploy nou:** push pe `master`; Render si Netlify reconstruiesc automat.
- **Nu se pun in chat, in Git sau in capturi de ecran:** `DATABASE_URL`, `ADMIN_PASSWORD`, `BREVO_API_KEY`, secretele JWT. Daca au fost expuse, se schimba.
