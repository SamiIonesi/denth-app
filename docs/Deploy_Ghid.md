# DenTh - Ghid de deploy gratuit (Neon + Render + Netlify + Brevo)

Rezultat: aplicatia este disponibila la o adresa web (`https://denth.netlify.app`), unde utilizatorii se pot inregistra, primesc emailuri cu linkuri si pot folosi aplicatia de pe orice dispozitiv. Backend-ul ruleaza la `https://denth-api.onrender.com`.

Stare: deploy realizat si verificat pe 26.12.2026 (login admin reusit).

Regula generala: parolele, cheile si secretele nu se scriu niciodata in chat, in Git sau in capturi de ecran. Se introduc exclusiv in panourile serviciilor.

## 0. Note generale
- Render gratuit blocheaza porturile SMTP (465/587), deci trimiterea de email prin SMTP (inclusiv Gmail) nu functioneaza acolo. Emailul pleaca printr-un API pe HTTPS (Brevo).
- Render gratuit adoarme serverul dupa ~15 minute fara trafic; prima cerere dupa pauza dureaza cam un minut.
- Documentele medicale (radiografii, retete) se salveaza pe discul serverului, care pe Render gratuit se sterge la fiecare repornire. Pentru teste este acceptabil; pentru folosire reala se activeaza stocarea externa descrisa in sectiunea "Stocare externa documente" de la finalul ghidului.
- Linkurile din email folosesc valoarea `FRONTEND_URL`. Daca aceasta se schimba, linkurile trimise anterior nu mai functioneaza.

## 1. Baza de date (Neon)
1. Cont pe neon.tech (login cu GitHub). Se creeaza un proiect in regiunea AWS Europe Central 1 (Frankfurt).
2. La intrebarea "what else does your app need?" se alege **Just Postgres for now**. Autentificarea, WebSocket-ul si documentele sunt deja in backend, deci Better Auth, Functions, Realtime si Object storage de la Neon nu sunt necesare.
3. Se alege "Just give me the connection strings" (nu promptul pentru asistent AI) si se copiaza stringul. Neon il ofera implicit in varianta "pooled", care trebuie ajustata intr-un notepad:
   - se sterge `-pooler` din host (`ep-...-pooler.c-9...` devine `ep-....c-9...`);
   - se sterge `&channel_binding=require` de la final, ramanand doar `?sslmode=require`.

   Forma finala: `postgresql://neondb_owner:PAROLA@ep-xxxx.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require`

   Alternativ, in Connect se dezactiveaza "Connection pooling" si se obtine direct varianta corecta. Migratiile Prisma necesita conexiunea directa.
4. Daca parola a ajuns vreodata intr-un chat, intr-un commit sau intr-o captura de ecran, se schimba: Neon > Roles > `neondb_owner` > Reset password, apoi se actualizeaza `DATABASE_URL` in Render (sectiunea 7).

## 2. Email (Brevo)
1. Cont pe brevo.com. In pagina de alegere a planului nu se alege niciun plan platit; planul Free exista (link la finalul paginii sau acces direct la `app.brevo.com`). In asistentul de inceput se alege "Send emails from my app or website" si "I'm not using any platform yet".
2. Settings > Senders, domains, IPs > Add a sender: nume `DenTh`, adresa Gmail a proprietarului; se confirma emailul primit. Avertismentul "Freemail domain is not recommended" nu blocheaza trimiterea, dar emailurile pot ajunge in Spam.
3. Settings > SMTP & API > fila **API keys & MCP** (nu fila SMTP) > Generate a new API key: nume `denth-render`, Access **Restricted**, la **Transactional email** se alege **All**, restul raman pe None. Cheia este afisata o singura data si se pastreaza pentru pasul 3.
4. Atentie: emailurile trimise "de la" o adresa Gmail prin Brevo pot ajunge in Spam, deci la primul test se verifica si folderul Spam. Alternativa pentru teste doar catre adresa proprie: Resend (`RESEND_API_KEY`, `EMAIL_FROM=DenTh <onboarding@resend.dev>`).

## 3. Backend (Render)
1. Cont pe render.com (login cu GitHub).
2. Dashboard > **+ New** (sus, dreapta) > **Blueprint** > repo-ul `denth-app` (daca nu apare: Configure account). Blueprint Name: `denth_app`, Branch: `master`, Blueprint Path: gol. Render citeste `render.yaml`.
3. Valorile cerute se lipesc direct in campuri:
   - `DATABASE_URL` = stringul de la Neon, ajustat ca la pasul 1 (fara `-pooler`, fara `channel_binding`)
   - `FRONTEND_URL` = `https://denth.netlify.app` (fara `/` la final; daca numele site-ului Netlify difera, se foloseste adresa reala)
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD` = contul de admin (parola lunga, unica, minim 8 caractere). Emailul trebuie sa fie o adresa controlata de proprietar (de exemplu un alias `nume+admin@gmail.com`), altfel o alta persoana ar putea prelua contul prin "Parola uitata". Seed-ul creeaza adminul doar daca emailul nu exista; schimbarea ulterioara a `ADMIN_EMAIL` creeaza un al doilea admin, iar `ADMIN_PASSWORD` nu modifica parola unui cont existent (pentru aceasta se foloseste schimbarea de parola din aplicatie)
   - `EMAIL_FROM` = `DenTh <adresa-verificata-in-Brevo>`
   - `BREVO_API_KEY` = cheia Brevo

   Secretele JWT sunt generate de Render. Planul serviciului: **Free**.
4. Dupa **Deploy Blueprint**, primul build dureaza ~2 minute. Adresa backend-ului este `https://denth-api.onrender.com`. Verificare: `.../health` trebuie sa raspunda `{"status":"ok","database":"up"}`. Jurnalul build-ului (Logs) contine spre final `Admin created: ...` sau `Admin already exists: ...`.
5. Swagger este pornit temporar la `.../docs` (`ENABLE_DOCS=true`), pentru trimiterea invitatiilor de medic pana exista panoul de administrare.

## 4. Frontend (Netlify)
1. Netlify > Projects > Add new project > Import an existing project > GitHub > repo-ul `denth-app`.
2. Project name: `denth` (determina adresa `denth.netlify.app`). Branch: `master`. **Base directory: `frontend`** (campul este gol implicit si se completeaza manual). Build command: `npm run build`. Publish directory: `dist`. Functions directory: neschimbat.
3. La Environment variables se adauga `VITE_API_URL` = `https://denth-api.onrender.com` (fara `/` la final). Variabilele `VITE_` se aplica doar la build: dupa adaugarea sau schimbarea lor se face Deploys > Trigger deploy > Clear cache and deploy site.
4. Deploy (1-2 minute). `FRONTEND_URL` din Render trebuie sa fie exact adresa site-ului (fara `/` la final); la schimbarea lui serviciul se reporneste.

## 5. Test
1. Se deschide adresa Netlify (la prima accesare backend-ul are nevoie de ~1 minut ca sa porneasca).
2. Se inregistreaza un pacient; emailul primit contine linkul de confirmare, dupa care autentificarea reuseste.
3. Autentificare cu contul de admin; invitatia de medic se creeaza din `.../docs`: `POST /auth/login` cu emailul si parola de admin, se copiaza `accessToken`, Authorize si se lipeste tokenul, apoi `POST /invitations` cu `{"email":"adresa-medicului","role":"DOCTOR","clinicId":1}`. Contul se activeaza din emailul primit.
4. Medicul seteaza programul la `/availability`; pacientul face o programare la `/book`.

## 6. Probleme intalnite si solutii
- **Login: "Something went wrong. Try again."** (nu "parola gresita"): serverul a raspuns cu o eroare. Cauza se gaseste in Render > denth-api > Logs. Cauza intalnita: `"expiresIn" should be a number of seconds`, deoarece `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` nu erau setate pe Render. Corectat in cod (valori implicite 900 s si 604800 s, commit "fix(auth): default token lifetimes").
- **Diagnostic rapid in browser:** F12 > Network > Fetch/XHR, apoi Sign in; in cererea `login` se citesc Status si Response. "CORS error" / failed: `FRONTEND_URL` nu coincide cu adresa site-ului. 404 sau cerere catre localhost: `VITE_API_URL` lipseste (si este necesar un rebuild). 500: se verifica Logs in Render.
- **Prima cerere dureaza ~1 minut:** serverul gratuit Render adoarme dupa inactivitate; comportament normal.
- **Gmail prin SMTP nu functioneaza pe Render gratuit** (porturi blocate); de aceea emailul pleaca prin API Brevo.

## 7. Operatii ulterioare
- **Schimbarea parolei Neon:** Neon > Roles > `neondb_owner` > Reset password; se construieste stringul nou (fara `-pooler`, fara `channel_binding`); Render > denth-api > Environment > `DATABASE_URL` > Edit > Save, rebuild, and deploy; se verifica `.../health`.
- **Schimbarea unei variabile de mediu in Render:** Environment > Edit > Save, rebuild, and deploy (serviciul reporneste automat).
- **Deploy nou:** push pe `master`; Render si Netlify reconstruiesc automat.
- **Nu se expun in chat, in Git sau in capturi de ecran:** `DATABASE_URL`, `ADMIN_PASSWORD`, `BREVO_API_KEY`, secretele JWT. Daca au fost expuse, se schimba.

## Stocare externa documente (optional, recomandat)
Aplicatia salveaza documentele intr-un bucket compatibil S3 cand variabila `S3_BUCKET` este setata; altfel le pastreaza pe disc.
1. Cont pe cloudflare.com, sectiunea R2 Object Storage (are plan gratuit). Se creeaza un bucket privat, de exemplu `denth-documents`.
2. In R2 se creeaza un API Token cu permisiunea "Object Read & Write" pentru acel bucket. Se noteaza Access Key ID, Secret Access Key si adresa endpoint (`https://<ID_CONT>.r2.cloudflarestorage.com`).
3. In Render, la serviciul `denth-api`, sectiunea Environment, se adauga: `S3_BUCKET` (numele bucketului), `S3_ENDPOINT` (adresa de la pasul 2), `S3_REGION` = `auto`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`. Cheile se introduc doar in Render, niciodata in cod sau in chat.
4. Dupa redeploy, se incarca un document, se face "Manual Deploy" din nou si se verifica ca documentul se mai descarca.
Documentele incarcate inainte de activare raman pe disc si nu mai sunt accesibile dupa activare (se reincarca).

## Plati cu Stripe (optional, mod test)
Fara chei Stripe, aplicatia foloseste o pagina de plata simulata. Pentru plati reale in mod test:
1. Cont pe stripe.com, cu comutatorul "Test mode" pornit. Din Developers > API keys se copiaza cheia secreta de test (`sk_test_...`).
2. Developers > Webhooks > Add endpoint: adresa `https://denth-api.onrender.com/payments/webhook/stripe`, evenimentele `checkout.session.completed` si `checkout.session.expired`. Se copiaza "Signing secret" (`whsec_...`).
3. In Render, la `denth-api`, se adauga `STRIPE_SECRET_KEY` si `STRIPE_WEBHOOK_SECRET`. Cheile se introduc doar in Render, niciodata in cod sau in chat.
4. Dupa redeploy, un pacient plateste un tratament cu cardul de test `4242 4242 4242 4242` (orice data viitoare si orice CVC). Dupa plata ajunge pe pagina "Rezultatul platii", care asteapta confirmarea webhook-ului.
Migratia pentru lista de asteptare (`20261228120000_waiting_list`) se aplica singura la deploy (`prisma migrate deploy` din `render:build`).
