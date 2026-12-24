# DenTh - Ghid de deploy gratuit (Neon + Render + Netlify + Brevo)

Rezultat: o adresa web (ex. `https://denth.netlify.app`) la care te inregistrezi, primesti emailuri cu linkuri si testezi aplicatia de pe orice dispozitiv.

Nu scrie NICIODATA parole, chei sau secrete in chat sau in Git. Le introduci doar in panourile serviciilor.

## 0. Ce trebuie sa stii
- Render gratuit blocheaza porturile SMTP (465/587), deci Gmail prin SMTP nu merge acolo. Emailul pleaca prin API (Brevo), pe HTTPS.
- Render gratuit adoarme serverul dupa ~15 minute fara trafic; prima cerere dupa pauza dureaza cam un minut.
- Documentele medicale (radiografii, retete) se salveaza pe discul serverului, care pe Render gratuit se sterge la fiecare repornire. Pentru teste e ok; pentru folosire reala trebuie stocare externa (pas ulterior).
- Linkurile din email arata catre `FRONTEND_URL`. Daca il schimbi, linkurile vechi nu mai merg.

## 1. Baza de date (Neon)
1. Cont pe neon.tech (login cu GitHub). Creeaza un proiect, regiunea Frankfurt (EU).
2. Din "Connect", alege conexiunea DIRECTA (fara "pooled") si copiaza stringul `postgresql://...?sslmode=require`. Il pastrezi pentru pasul 3.

## 2. Email (Brevo)
1. Cont pe brevo.com (gratuit). La "Senders, Domains & Dedicated IPs" adauga un expeditor (adresa ta Gmail) si confirma emailul primit.
2. "SMTP & API" > "API Keys" > genereaza o cheie. O pastrezi pentru pasul 3.
3. Atentie: emailurile trimise "de la" o adresa Gmail prin Brevo pot ajunge in Spam. Verifica Spam la primul test. Alternativa pentru teste doar catre adresa ta: Resend (`RESEND_API_KEY`, `EMAIL_FROM=DenTh <onboarding@resend.dev>`).

## 3. Backend (Render)
1. Cont pe render.com (login cu GitHub).
2. New > Blueprint > alege repo-ul `denth-app`. Render citeste `render.yaml`.
3. Cand cere valorile, completeaza:
   - `DATABASE_URL` = stringul de la Neon
   - `FRONTEND_URL` = adresa Netlify (o stii dupa pasul 4; o poti seta si dupa, in Environment)
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD` = contul tau de admin (parola lunga, unica)
   - `EMAIL_FROM` = `DenTh <adresa-verificata-in-Brevo>`
   - `BREVO_API_KEY` = cheia Brevo
   Secretele JWT le genereaza Render singur.
4. Dupa build, adresa backend-ului arata ca `https://denth-api.onrender.com`. Verifica `.../health` (trebuie sa raspunda `{"status":"ok"}`).
5. Swagger este pornit temporar la `.../docs` (`ENABLE_DOCS=true`), ca sa poti trimite invitatii de medic pana exista panoul de administrare.

## 4. Frontend (Netlify)
1. Netlify > Add new site > Import from Git > repo-ul `denth-app`. Citeste `netlify.toml` (base `frontend`).
2. Site configuration > Environment variables: `VITE_API_URL` = adresa backend-ului de la Render, fara `/` la final.
3. Deploy. Poti schimba numele site-ului in Site configuration > Change site name.
4. Intoarce-te la Render si seteaza `FRONTEND_URL` = adresa Netlify (fara `/` la final); serviciul se reporneste.

## 5. Test
1. Deschide adresa Netlify (prima data asteapta ~1 minut pentru backend).
2. Inregistreaza un pacient, deschide emailul, apasa linkul de confirmare, intra in cont.
3. Intra cu contul de admin, creeaza invitatia de medic din `.../docs` (POST /invitations), activeaza contul din email.
