import { createRequire } from 'node:module';
export default async function (B, BE, dbUrl) {
  const { Client } = createRequire(BE + '/package.json')('pg');
  const db = new Client({ connectionString: dbUrl }); await db.connect();
  let pass = 0, fail = 0;
  const j = async (m, p, body, tok) => { const isF = body instanceof FormData; const r = await fetch(B + p, { method: m, headers: { ...(body && !isF ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? (isF ? body : JSON.stringify(body)) : undefined }); let d; try { d = await r.json(); } catch { d = null; } return { s: r.status, d }; };
  const ok = (name, cond, extra) => { cond ? pass++ : (fail++, console.log('FAIL', name, extra ?? '')); };
  const expect = async (name, p, want = [200, 201]) => { const r = await p; ok(name, want.includes(r.s), `${r.s} ${JSON.stringify(r.d).slice(0, 220)}`); return r; };
  const admin = (await j('POST', '/auth/login', { email: 'admin@test.local', password: 'Admin12345!' })).d.accessToken;
  const pick = (await db.query(`SELECT cms."_pk_ClinicMedicalServiceId" id, ms."_fk_SpecializationId" spec FROM "ClinicMedicalService" cms JOIN "MedicalService" ms ON ms."_pk_MedicalServiceId"=cms."_fk_MedicalServiceId" WHERE cms."_fk_ClinicId"=1 AND ms."_fk_SpecializationId" IS NOT NULL ORDER BY 1 LIMIT 1`)).rows[0];
  await j('POST', '/invitations', { email: 'doc@test.local', role: 'DOCTOR', clinicId: 1 }, admin);
  const tk = (await db.query(`SELECT "AccountInvitationToken" t FROM "AccountInvitation" LIMIT 1`)).rows[0].t;
  await j('POST', '/invitations/accept', { token: tk, password: 'Parola12345!', firstName: 'Test', lastName: 'doc', phoneNo: '0722000000', gdprConsent: true, specializationId: pick.spec });
  const login = async (e) => (await j('POST', '/auth/login', { email: e, password: 'Parola12345!' })).d.accessToken;
  const doc = await login('doc@test.local');
  const doctorId = (await j('GET', '/users/me', null, doc)).d.doctor.id;
  await j('PUT', `/doctors/${doctorId}/availability`, { days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'].map((weekday) => ({ weekday, startTime: '09:00', endTime: '17:00' })) }, doc);
  // a brand new patient, nothing else set up
  await expect('register', j('POST', '/auth/register', { email: 'pat@test.local', password: 'Parola12345!', firstName: 'Ion', lastName: 'Pacient', phoneNo: '0733000000', gdprConsent: true }));
  const pat = await login('pat@test.local');
  const clinics = await expect('GET /clinics (public)', j('GET', '/clinics'));
  ok('clinic has id+name', clinics.d[0].id && clinics.d[0].name);
  const docs = await expect('GET /doctors (patient)', j('GET', '/doctors', null, pat)); ok('doctors carry clinicId', docs.d.every((d) => d.clinicId && d.specialization?.id));
  const svc = await expect('clinic services (patient)', j('GET', `/clinics/1/services`, null, pat));
  let d = new Date(); d.setUTCDate(d.getUTCDate() + 8); while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  const date = d.toISOString().slice(0, 10);
  const slots = await expect('slots (patient)', j('GET', `/doctors/${doctorId}/slots?date=${date}&clinicMedicalServiceId=${pick.id}`, null, pat));
  const b = await expect('patient books (no patientId)', j('POST', '/appointments', { doctorId, clinicMedicalServiceId: pick.id, dateTime: slots.d.slots[0].start }, pat));
  ok('patient booking starts REQUESTED', b.d.status === 'REQUESTED', b.d.status);
  const own = await expect('own appointments', j('GET', '/appointments?page=1&limit=20', null, pat)); ok('only own', own.d.total === 1);
  const bad = await j('POST', '/appointments', { patientId: 999, doctorId, clinicMedicalServiceId: pick.id, dateTime: slots.d.slots[2].start }, pat);
  console.log('INFO patient sends patientId ->', bad.s);
  await expect('patient reschedule', j('PATCH', `/appointments/${b.d.id}/reschedule`, { dateTime: slots.d.slots[6].start }, pat));
  // notice policy: move the appointment to 2 hours from now straight in the DB, then try to cancel
  await db.query(`UPDATE "Appointment" SET "AppointmentDateTime" = now() + interval '2 hours' WHERE "_pk_AppointmentId" = $1`, [b.d.id]);
  const late = await j('PATCH', `/appointments/${b.d.id}/cancel`, undefined, pat); ok('late cancel is 400', late.s === 400, late.s);
  const lateMove = await j('PATCH', `/appointments/${b.d.id}/reschedule`, { dateTime: slots.d.slots[3].start }, pat); ok('late reschedule is 400', lateMove.s === 400, lateMove.s);
  await db.query(`UPDATE "Appointment" SET "AppointmentDateTime" = $2 WHERE "_pk_AppointmentId" = $1`, [b.d.id, slots.d.slots[6].start]);
  const b2 = await expect('second booking', j('POST', '/appointments', { doctorId, clinicMedicalServiceId: pick.id, dateTime: slots.d.slots[10].start }, pat));
  await expect('patient cancels in time', j('PATCH', `/appointments/${b2.d.id}/cancel`, undefined, pat));
  // review: not allowed before completion
  const early = await j('POST', '/reviews', { appointmentId: b.d.id, score: 5 }, pat); ok('review before completion rejected', [400, 409].includes(early.s), early.s);
  await expect('doctor confirms', j('PATCH', `/appointments/${b.d.id}/confirm`, undefined, doc));
  await expect('doctor completes', j('PATCH', `/appointments/${b.d.id}/complete`, undefined, doc));
  await expect('review', j('POST', '/reviews', { appointmentId: b.d.id, score: 5, comment: 'Foarte bine' }, pat));
  const dup = await j('POST', '/reviews', { appointmentId: b.d.id, score: 4 }, pat); ok('second review is 409', dup.s === 409, dup.s);
  // record, treatments, documents
  const pid = (await j('GET', '/patients?search=Pacient', null, doc)).d.data[0].id;
  await j('PUT', `/medical-records/patient/${pid}`, { medicalHistory: 'Istoric', allergies: 'Penicilina' }, doc);
  const rec = await expect('record/me', j('GET', '/medical-records/me', null, pat)); ok('record/me shape', rec.d.record.allergies === 'Penicilina' && rec.d.patient.id === pid);
  const tr = await expect('doctor treatment', j('POST', '/treatments', { patientId: pid, appointmentId: b.d.id, description: 'Detartraj', date, items: [{ clinicMedicalServiceId: pick.id, quantity: 1 }] }, doc));
  const fd = new FormData(); fd.append('type', 'PRESCRIPTION'); fd.append('file', new Blob([Buffer.from('%PDF-1.4\n%%EOF\n')], { type: 'application/pdf' }), 'r.pdf');
  const up = await expect('doctor uploads', j('POST', `/treatments/${tr.d.id}/documents`, fd, doc));
  const mine = await expect('treatments (patient, no patientId)', j('GET', '/treatments?page=1&limit=10', null, pat));
  ok('patient sees own treatment with doc', mine.d.total === 1 && mine.d.data[0].medicalDocuments.length === 1 && Number(mine.d.data[0].totals.balance) > 0);
  const dl = await fetch(B + `/documents/${up.d.id}/download`, { headers: { authorization: 'Bearer ' + pat } }); ok('patient downloads own document', dl.status === 200, dl.status);
  // a second patient must not see any of it
  await j('POST', '/auth/register', { email: 'other@test.local', password: 'Parola12345!', firstName: 'Alt', lastName: 'Pacient', phoneNo: '0733000001', gdprConsent: true });
  const other = await login('other@test.local');
  ok('other patient sees no treatments', (await j('GET', '/treatments', null, other)).d.total === 0);
  ok('other patient cannot download document', (await fetch(B + `/documents/${up.d.id}/download`, { headers: { authorization: 'Bearer ' + other } })).status >= 403);
  ok('other patient sees no appointments', (await j('GET', '/appointments', null, other)).d.total === 0);
  // online payment, exactly as the UI sends it, then the mock checkout page
  const pay = await expect('pay online', j('POST', '/payments/online', { treatmentId: tr.d.id }, pat));
  ok('checkoutUrl points at the app', /\/payments\/mock-checkout\?paymentId=\d+/.test(pay.d.checkoutUrl), pay.d.checkoutUrl);
  const again = await j('POST', '/payments/online', { treatmentId: tr.d.id }, pat); console.log('INFO second online payment while pending ->', again.s);
  const one = await expect('GET /payments/:id (patient)', j('GET', `/payments/${pay.d.payment.id}`, null, pat)); ok('payment shape for checkout page', one.d.status === 'PENDING' && one.d.allocations[0].treatment.description === 'Detartraj' && one.d.amount);
  ok('other patient cannot read it', (await j('GET', `/payments/${pay.d.payment.id}`, null, other)).s >= 403);
  await expect('mock confirm', j('POST', `/payments/${pay.d.payment.id}/mock-confirm`, undefined, pat));
  const conf2 = await j('POST', `/payments/${pay.d.payment.id}/mock-confirm`, undefined, pat); ok('confirm twice is idempotent', conf2.s === 200 && conf2.d.status === 'COMPLETED', conf2.s);
  const list = await expect('payments (patient)', j('GET', '/payments?page=1&limit=20', null, pat)); ok('patient ledger own only', list.d.total >= 1 && list.d.data.every((p) => p.patientId === pid));
  const after = await j('GET', '/treatments', null, pat); ok('treatment fully paid after checkout', Number(after.d.data[0].totals.balance) === 0, JSON.stringify(after.d.data[0].totals));
  const refund = await j('POST', `/payments/${pay.d.payment.id}/refund`, undefined, pat); ok('patient cannot refund', refund.s === 403, refund.s);
  // role walls
  for (const [n, p] of [['stock', '/stock'], ['reports', '/reports/stock'], ['patients', '/patients'], ['record of others', `/medical-records/patient/${pid}`]]) ok('patient blocked from ' + n, (await j('GET', p, null, pat)).s === 403);
  console.log(`RESULT pass=${pass} fail=${fail}`);
  await db.end();
  return fail;
}
