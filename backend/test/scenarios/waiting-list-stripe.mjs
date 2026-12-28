import { createRequire } from 'node:module';
import crypto from 'node:crypto';
export default async function (B, BE, dbUrl) {
  const { Client } = createRequire(BE + '/package.json')('pg');
  const db = new Client({ connectionString: dbUrl }); await db.connect();
  let pass = 0, fail = 0;
  const j = async (m, p, body, tok, headers = {}, raw) => { const r = await fetch(B + p, { method: m, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}), ...headers }, body: raw ?? (body ? JSON.stringify(body) : undefined) }); let d; try { d = await r.json(); } catch { d = null; } return { s: r.status, d }; };
  const ok = (name, cond, extra) => { cond ? pass++ : (fail++, console.log('FAIL', name, extra ?? '')); };
  const admin = (await j('POST', '/auth/login', { email: 'admin@test.local', password: 'Admin12345!' })).d.accessToken;
  const pick = (await db.query(`SELECT cms."_pk_ClinicMedicalServiceId" id, ms."_fk_SpecializationId" spec FROM "ClinicMedicalService" cms JOIN "MedicalService" ms ON ms."_pk_MedicalServiceId"=cms."_fk_MedicalServiceId" WHERE cms."_fk_ClinicId"=1 AND ms."_fk_SpecializationId" IS NOT NULL ORDER BY 1 LIMIT 1`)).rows[0];
  const login = async (e) => (await j('POST', '/auth/login', { email: e, password: 'Parola12345!' })).d.accessToken;
  const invite = async (email, role, clinicId, spec) => {
    await j('POST', '/invitations', { email, role, clinicId }, admin);
    const tk = (await db.query(`SELECT "AccountInvitationToken" t FROM "AccountInvitation" ORDER BY "_pk_AccountInvitationId" DESC LIMIT 1`)).rows[0].t;
    await j('POST', '/invitations/accept', { token: tk, password: 'Parola12345!', firstName: 'T', lastName: email.split('@')[0], phoneNo: '0722000000', gdprConsent: true, ...(spec ? { specializationId: spec } : {}) });
    return login(email);
  };
  const doc = await invite('docW@test.local', 'DOCTOR', 1, pick.spec);
  const docId = (await j('GET', '/users/me', null, doc)).d.doctor.id;
  const week = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'].map((weekday) => ({ weekday, startTime: '09:00', endTime: '17:00' }));
  await j('PUT', `/doctors/${docId}/availability`, { days: week }, doc);
  const reg = async (e, n) => { await j('POST', '/auth/register', { email: e, password: 'Parola12345!', firstName: n, lastName: 'Wait', phoneNo: '0733000000', gdprConsent: true }); const t = await login(e); return { t, pid: (await j('GET', '/users/me', null, t)).d.patient.id, uid: (await j('GET', '/users/me', null, t)).d.id }; };
  const A = await reg('wa@test.local', 'Ana'), Bp = await reg('wb@test.local', 'Bob'), C = await reg('wc@test.local', 'Cora');
  const date = new Date(Date.now() + 7 * 86400000); while ([0, 6].includes(date.getDay())) date.setDate(date.getDate() + 1);
  const day = date.toISOString().slice(0, 10);
  const slotsOf = async (tok) => (await j('GET', `/doctors/${docId}/slots?date=${day}&clinicMedicalServiceId=${pick.id}`, null, tok)).d.slots;

  ok('joining with free slots is refused (409)', (await j('POST', '/waiting-list', { doctorId: docId, clinicMedicalServiceId: pick.id, date: day }, Bp.t)).s === 409);
  // fill the day with staff bookings for patient A
  const booked = [];
  for (let i = 0; i < 40; i++) {
    const s = await slotsOf(A.t); if (!s.length) break;
    const r = await j('POST', '/appointments', { doctorId: docId, clinicMedicalServiceId: pick.id, dateTime: s[0].start, patientId: A.pid }, doc);
    if (r.s !== 201) { console.log('FILL', r.s, JSON.stringify(r.d)); break; }
    booked.push(r.d.id);
  }
  ok('day filled', booked.length > 0 && (await slotsOf(A.t)).length === 0, booked.length);

  const body = { doctorId: docId, clinicMedicalServiceId: pick.id, date: day };
  const jb = await j('POST', '/waiting-list', body, Bp.t);
  ok('join when full -> 201', jb.s === 201 && jb.d.doctor.lastName, JSON.stringify(jb));
  ok('duplicate join -> 409', (await j('POST', '/waiting-list', body, Bp.t)).s === 409);
  ok('past date -> 409', (await j('POST', '/waiting-list', { ...body, date: '2020-01-06' }, C.t)).s === 409);
  ok('bad date format -> 400', (await j('POST', '/waiting-list', { ...body, date: '12.01.2027' }, C.t)).s === 400);
  ok('unknown doctor -> 404', (await j('POST', '/waiting-list', { ...body, doctorId: 99999 }, C.t)).s === 404);
  ok('wrong service -> 400', (await j('POST', '/waiting-list', { ...body, clinicMedicalServiceId: 99999 }, C.t)).s === 400);
  ok('doctor cannot join', (await j('POST', '/waiting-list', body, doc)).s === 403);
  ok('own list has the entry', (await j('GET', '/waiting-list', null, Bp.t)).d.length === 1);
  ok('other patient sees an empty list', (await j('GET', '/waiting-list', null, C.t)).d.length === 0);
  ok('other patient cannot delete it (404)', (await j('DELETE', `/waiting-list/${jb.d.id}`, undefined, C.t)).s === 404);
  ok('waiting list needs login', (await j('GET', '/waiting-list')).s === 401);

  // cora joins and leaves
  const jc = await j('POST', '/waiting-list', body, C.t); ok('cora joins', jc.s === 201);
  ok('cora leaves', (await j('DELETE', `/waiting-list/${jc.d.id}`, undefined, C.t)).s === 200 && (await j('GET', '/waiting-list', null, C.t)).d.length === 0);
  const jc2 = await j('POST', '/waiting-list', body, C.t); ok('cora joins again', jc2.s === 201);

  // a freed slot notifies the waiting patients exactly once
  const countNotif = async (t) => (await j('GET', '/notifications', null, t)).d.filter((n) => /loc|slot/i.test(n.message)).length;
  const before = [await countNotif(Bp.t), await countNotif(C.t)];
  ok('doctor cancels one booking', (await j('PATCH', `/appointments/${booked[0]}/cancel`, undefined, doc)).s === 200);
  const afterB = await countNotif(Bp.t), afterC = await countNotif(C.t);
  ok('bob notified', afterB === before[0] + 1, `${before[0]} -> ${afterB}`);
  ok('cora notified', afterC === before[1] + 1, `${before[1]} -> ${afterC}`);
  const nrow = (await db.query(`SELECT "WaitingListEntryNotifiedAt" n FROM "WaitingListEntry" WHERE "_pk_WaitingListEntryId"=${jb.d.id}`)).rows[0];
  ok('notifiedAt set', !!nrow.n);
  ok('slot is free again', (await slotsOf(Bp.t)).length >= 1);
  // a second cancellation does not notify again
  await j('PATCH', `/appointments/${booked[1]}/cancel`, undefined, doc);
  ok('no second notice', (await countNotif(Bp.t)) === afterB);

  // booking the day removes the patient from the list
  const s = await slotsOf(Bp.t);
  const bk = await j('POST', '/appointments', { doctorId: docId, clinicMedicalServiceId: pick.id, dateTime: s[0].start }, Bp.t);
  ok('bob books the freed slot', bk.s === 201, bk.s);
  ok('bob removed from the list after booking', (await j('GET', '/waiting-list', null, Bp.t)).d.length === 0);
  ok('cora still waiting', (await j('GET', '/waiting-list', null, C.t)).d.length === 1);
  const a = await db.query(`SELECT count(*)::int c FROM "AuditLog" WHERE "AuditLogAffectedEntity"='WaitingListEntry'`);
  ok('audit rows written', a.rows[0].c >= 3, a.rows[0].c);

  // ---- Stripe webhook (signature path; no call to Stripe itself)
  await j('PATCH', `/appointments/${booked[2]}/confirm`, undefined, doc);
  await j('PATCH', `/appointments/${booked[2]}/complete`, undefined, doc);
  const tr = await j('POST', '/treatments', { patientId: A.pid, appointmentId: booked[2], description: 'Detartraj', date: new Date().toISOString().slice(0, 10), items: [{ clinicMedicalServiceId: pick.id, quantity: 1 }] }, doc);
  ok('treatment created', tr.s === 201, tr.s + JSON.stringify(tr.d));
  const pay = await j('POST', '/payments/online', { treatmentId: tr.d.id }, A.t);
  ok('online payment pending', pay.s === 201 && pay.d.payment.status === 'PENDING', pay.s);
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const event = JSON.stringify({ type: 'checkout.session.completed', data: { object: { metadata: { paymentId: String(pay.d.payment.id) } } } });
  const sign = (t, payload) => `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex')}`;
  const now = Math.floor(Date.now() / 1000);
  const post = (sig, payload = event) => j('POST', '/payments/webhook/stripe', null, null, { 'content-type': 'application/json', ...(sig ? { 'stripe-signature': sig } : {}) }, payload);
  ok('webhook without signature -> 400', (await post(null)).s === 400);
  ok('webhook with wrong signature -> 400', (await post(`t=${now},v1=${'0'.repeat(64)}`)).s === 400);
  ok('webhook with a tampered body -> 400', (await post(sign(now, event), event.replace(/"paymentId":"\d+"/, '"paymentId":"999"'))).s === 400);
  ok('webhook with an old timestamp -> 400', (await post(sign(now - 3600, event))).s === 400);
  ok('payment still pending', (await j('GET', `/payments/${pay.d.payment.id}`, null, A.t)).d.status === 'PENDING');
  ok('valid webhook -> 200', (await post(sign(now, event))).s === 200);
  ok('payment completed by the webhook', (await j('GET', `/payments/${pay.d.payment.id}`, null, A.t)).d.status === 'COMPLETED');
  ok('webhook is idempotent', (await post(sign(now, event))).s === 200 && (await j('GET', `/payments/${pay.d.payment.id}`, null, A.t)).d.status === 'COMPLETED');
  console.log('RESULT', 'pass=' + pass, 'fail=' + fail); await db.end(); return fail;
}
