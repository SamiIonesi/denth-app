# DenTh - Documentația API-ului (backend)

> Generat din aplicația care rulează (Swagger / OpenAPI). Documentația interactivă este disponibilă la `http://localhost:3000/docs` când serverul rulează în modul de dezvoltare. Totalul curent: **115 endpoint-uri**.

## Convenții

- Autentificare: header `Authorization: Bearer <accessToken>`. Access token 15 minute, refresh token 7 zile (`POST /auth/refresh`).
- Roluri: `PACIENT`, `MEDIC`, `ASISTENT`, `ADMIN`. Coloana *Acces* arată cine poate apela ruta.
- Conturile de medic, asistent și admin se creează **doar prin invitație** trimisă de ADMIN. Pacienții se înregistrează singuri (`POST /auth/register`, cu consimțământ GDPR obligatoriu).
- Erori: `400` validare, `401` fără token / token invalid, `403` rol insuficient sau date care nu îți aparțin, `404` inexistent, `409` conflict (ex. slot ocupat).
- Liste paginate: parametrii `page` și `limit`; răspunsul are forma `{ data, total, page, limit }`.
- Orele sunt stocate în UTC; sloturile și programul clinicii se interpretează în fusul `Europe/Bucharest` (`CLINIC_TIMEZONE`).
- WebSocket (Socket.IO) pe același port: conectare cu `auth: { token: <accessToken> }`. Evenimente: `notification:new`, `chat:message`, `chat:read`, `slots:changed`.

## Aplicație

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/` | public |

## Stare server

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/health` | public |

## Jurnal de audit

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/audit` | ADMIN |

## Notificări

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/notifications` | orice cont autentificat |
| GET | `/notifications/unread-count` | orice cont autentificat |
| PATCH | `/notifications/read-all` | orice cont autentificat |
| PATCH | `/notifications/{id}/read` | orice cont autentificat |

## Autentificare

| Metodă | Rută | Acces |
|---|---|---|
| POST | `/auth/register` | public |
| POST | `/auth/login` | public |
| GET | `/auth/me` | public |
| POST | `/auth/refresh` | public |
| GET | `/auth/verify-email` | public |
| POST | `/auth/forgot-password` | public |
| POST | `/auth/reset-password` | public |
| POST | `/auth/resend-verification` | public |
| POST | `/auth/change-password` | public |

## Invitații (cont medic / asistent / admin)

| Metodă | Rută | Acces |
|---|---|---|
| POST | `/invitations` | ADMIN |
| GET | `/invitations` | ADMIN |
| DELETE | `/invitations/{id}` | ADMIN |
| GET | `/invitations/validate` | public |
| POST | `/invitations/accept` | public |

## Clinici și program de funcționare

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/clinics` | public |
| POST | `/clinics` | ADMIN |
| GET | `/clinics/{id}` | public |
| PATCH | `/clinics/{id}` | ADMIN |
| DELETE | `/clinics/{id}` | ADMIN |
| GET | `/clinics/{id}/schedule` | public |
| PUT | `/clinics/{id}/schedule` | ADMIN |

## Geografie (țări, județe, orașe)

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/geo/countries` | public |
| GET | `/geo/counties` | public |
| GET | `/geo/cities` | public |
| POST | `/geo/cities` | ADMIN |

## Specializări

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/specializations` | public |
| POST | `/specializations` | ADMIN |
| PATCH | `/specializations/{id}` | ADMIN |
| DELETE | `/specializations/{id}` | ADMIN |

## Servicii medicale și lista de prețuri

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/medical-services` | public |
| POST | `/medical-services` | ADMIN |
| PATCH | `/medical-services/{id}` | ADMIN |
| DELETE | `/medical-services/{id}` | ADMIN |
| GET | `/clinics/{clinicId}/services` | public |
| PUT | `/clinics/{clinicId}/services/{serviceId}` | ADMIN |
| DELETE | `/clinics/{clinicId}/services/{serviceId}` | ADMIN |

## Utilizatori

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/users/me` | orice cont autentificat |
| PATCH | `/users/me` | orice cont autentificat |
| GET | `/users` | ADMIN |
| PATCH | `/users/{id}/active` | ADMIN |

## Medici

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/doctors` | public |
| GET | `/doctors/admin/all` | ADMIN |
| GET | `/doctors/{id}` | public |
| PATCH | `/doctors/{id}` | ADMIN |

## Asistenți

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/assistants` | ADMIN |
| PATCH | `/assistants/{id}` | ADMIN |

## Pacienți

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/patients` | MEDIC, ASISTENT, ADMIN |
| GET | `/patients/{id}` | MEDIC, ASISTENT, ADMIN |

## Disponibilitate medic și sloturi

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/doctors/{id}/availability` | public |
| PUT | `/doctors/{id}/availability` | MEDIC, ADMIN |
| GET | `/doctors/{id}/time-off` | orice cont autentificat |
| POST | `/doctors/{id}/time-off` | MEDIC, ADMIN |
| DELETE | `/time-off/{id}` | MEDIC, ADMIN |
| GET | `/doctors/{id}/slots` | orice cont autentificat |

## Programări

| Metodă | Rută | Acces |
|---|---|---|
| POST | `/appointments` | orice cont autentificat |
| GET | `/appointments` | orice cont autentificat |
| GET | `/appointments/{id}` | orice cont autentificat |
| PATCH | `/appointments/{id}/confirm` | orice cont autentificat |
| PATCH | `/appointments/{id}/cancel` | orice cont autentificat |
| PATCH | `/appointments/{id}/reschedule` | orice cont autentificat |
| PATCH | `/appointments/{id}/complete` | orice cont autentificat |

## Fișă medicală

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/medical-records/me` | PACIENT |
| GET | `/medical-records/patient/{patientId}` | MEDIC |
| PUT | `/medical-records/patient/{patientId}` | MEDIC |

## Tratamente

| Metodă | Rută | Acces |
|---|---|---|
| POST | `/treatments` | MEDIC |
| GET | `/treatments` | MEDIC, PACIENT |
| GET | `/treatments/{id}` | MEDIC, PACIENT |
| PATCH | `/treatments/{id}` | MEDIC |
| DELETE | `/treatments/{id}` | MEDIC |
| GET | `/treatments/{id}/documents` | MEDIC, PACIENT |
| POST | `/treatments/{id}/documents` | MEDIC |

## Documente medicale

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/documents/{id}/download` | MEDIC, PACIENT |
| DELETE | `/documents/{id}` | MEDIC |

## Plăți

| Metodă | Rută | Acces |
|---|---|---|
| POST | `/payments` | MEDIC, ADMIN |
| GET | `/payments` | PACIENT, MEDIC, ADMIN |
| POST | `/payments/online` | PACIENT |
| POST | `/payments/{id}/mock-confirm` | PACIENT |
| POST | `/payments/{id}/refund` | MEDIC, ADMIN |
| GET | `/payments/{id}` | PACIENT, MEDIC, ADMIN |
| POST | `/payments/webhook/stripe` | public |

## Stocuri, furnizori, comenzi

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/stock` | MEDIC, ADMIN |
| POST | `/stock` | MEDIC, ADMIN |
| PATCH | `/stock/{id}` | MEDIC, ADMIN |
| DELETE | `/stock/{id}` | MEDIC, ADMIN |
| PATCH | `/stock/{id}/adjust` | MEDIC, ADMIN |

## Furnizori

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/suppliers` | MEDIC, ADMIN |
| POST | `/suppliers` | MEDIC, ADMIN |
| GET | `/suppliers/{id}` | MEDIC, ADMIN |
| PATCH | `/suppliers/{id}` | MEDIC, ADMIN |
| DELETE | `/suppliers/{id}` | MEDIC, ADMIN |

## Comenzi către furnizori

| Metodă | Rută | Acces |
|---|---|---|
| POST | `/orders` | MEDIC |
| GET | `/orders` | MEDIC, ADMIN |
| GET | `/orders/{id}` | MEDIC, ADMIN |
| PATCH | `/orders/{id}/status` | MEDIC, ADMIN |

## Chat

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/chat/contacts` | PACIENT, MEDIC, ASISTENT |
| GET | `/chat/conversations` | PACIENT, MEDIC, ASISTENT |
| GET | `/chat/messages/{userId}` | PACIENT, MEDIC, ASISTENT |
| POST | `/chat/messages` | PACIENT, MEDIC, ASISTENT |
| PATCH | `/chat/messages/{userId}/read` | PACIENT, MEDIC, ASISTENT |

## Recenzii

| Metodă | Rută | Acces |
|---|---|---|
| POST | `/reviews` | PACIENT |
| GET | `/reviews` | ADMIN |
| GET | `/doctors/{id}/reviews` | public |
| PATCH | `/reviews/{id}/approval` | ADMIN |

## Rapoarte

| Metodă | Rută | Acces |
|---|---|---|
| GET | `/reports/appointments` | MEDIC, ADMIN |
| GET | `/reports/financial` | MEDIC, ADMIN |
| GET | `/reports/treatments` | MEDIC, ADMIN |
| GET | `/reports/patients` | MEDIC, ADMIN |
| GET | `/reports/stock` | MEDIC, ADMIN |

## Fluxuri principale

1. **Cont medic / asistent:** ADMIN trimite `POST /invitations` -> invitatul primește e-mail cu link -> `POST /invitations/accept` creează contul (cu e-mail deja verificat).
2. **Programare:** pacientul alege clinica și medicul -> `GET /doctors/:id/slots?date=&clinicMedicalServiceId=` -> `POST /appointments`. Medicul confirmă (`PATCH /appointments/:id/confirm`). Anularea și reprogramarea de către pacient respectă `CANCELLATION_MIN_HOURS` (implicit 24 h); o reprogramare cere o nouă confirmare.
3. **Consult:** medicul marchează programarea ca finalizată -> creează tratamentul (`POST /treatments`) cu serviciile efectuate (totalul se calculează din lista de prețuri a clinicii) -> poate atașa documente (PDF/PNG/JPEG, max. 10 MB).
4. **Plată:** în clinică (`POST /payments`, numerar / card, înregistrată de medic) sau online (`POST /payments/online`). Fără `STRIPE_SECRET_KEY` se folosește furnizorul MOCK, confirmat prin `POST /payments/:id/mock-confirm`.
5. **Stoc:** la livrarea unei comenzi (`SENT -> CONFIRMED -> DELIVERED`) stocul crește automat; la scăderea sub pragul minim se trimite o alertă medicului.
6. **Recenzie:** doar pentru programări finalizate, un singur scor (1-5) per programare; ADMIN aprobă recenziile.
