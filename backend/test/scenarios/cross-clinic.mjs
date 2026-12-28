import { createRequire } from 'node:module';
export default async function (B, BE, dbUrl) {
  const { Client } = createRequire(BE + '/package.json')('pg');
  const db = new Client({ connectionString: dbUrl }); await db.connect();
  let pass = 0, fail = 0;
  const j = async (m, p, body, tok) => { const r = await fetch(B + p, { method: m, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let d; try { d = await r.json(); } catch { d = null; } return { s: r.status, d }; };
  const ok = (name, cond, extra) => { cond ? pass++ : (fail++, console.log('FAIL', name, extra ?? '')); };
  const admin = (await j('POST', '/auth/login', { email: 'admin@test.local', password: 'Admin12345!' })).d.accessToken;
  const pickFor = async (cid) => (await db.query(`SELECT cms."_pk_ClinicMedicalServiceId" id, ms."_fk_SpecializationId" spec FROM "ClinicMedicalService" cms JOIN "MedicalService" ms ON ms."_pk_MedicalServiceId"=cms."_fk_MedicalServiceId" WHERE cms."_fk_ClinicId"=${cid} AND ms."_fk_SpecializationId" IS NOT NULL ORDER BY 1 LIMIT 1`)).rows[0];
  const p1 = await pickFor(1), p2 = await pickFor(2);
  ok('services exist in both clinics', p1 && p2);
  const login = async (e) => (await j('POST', '/auth/login', { email: e, password: 'Parola12345!' })).d.accessToken;
  const invite = async (email, role, clinicId, spec) => {
    const iv = await j('POST', '/invitations', { email, role, clinicId }, admin); if (iv.s >= 300) console.log('INVITE', email, iv.s, JSON.stringify(iv.d));
    const tk = (await db.query(`SELECT "AccountInvitationToken" t FROM "AccountInvitation" ORDER BY "_pk_AccountInvitationId" DESC LIMIT 1`)).rows[0].t;
    const r = await j('POST', '/invitations/accept', { token: tk, password: 'Parola12345!', firstName: 'T', lastName: email.split('@')[0], phoneNo: '0722000000', gdprConsent: true, ...(spec ? { specializationId: spec } : {}) });
    ok('accept ' + email, r.s === 201 || r.s === 200, r.s);
    return login(email);
  };
  const docA = await invite('docA@test.local', 'DOCTOR', 1, p1.spec);
  const docB = await invite('docB@test.local', 'DOCTOR', 2, p2.spec);
  const asA = await invite('asA@test.local', 'ASSISTANT', 1);
  const week = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'].map((weekday) => ({ weekday, startTime: '09:00', endTime: '17:00' }));
  const idA = (await j('GET', '/users/me', null, docA)).d.doctor.id, idB = (await j('GET', '/users/me', null, docB)).d.doctor.id;
  await j('PUT', `/doctors/${idA}/availability`, { days: week }, docA); await j('PUT', `/doctors/${idB}/availability`, { days: week }, docB);
  await j('POST', '/auth/register', { email: 'pat@test.local', password: 'Parola12345!', firstName: 'Ion', lastName: 'Pacient', phoneNo: '0733000000', gdprConsent: true });
  const pat = await login('pat@test.local');
  const pid = (await j('GET', '/users/me', null, pat)).d.patient.id;
  const date = new Date(Date.now() + 7 * 86400000); while ([0, 6].includes(date.getDay())) date.setDate(date.getDate() + 1);
  const day = date.toISOString().slice(0, 10);
  const slotsB = await j('GET', `/doctors/${idB}/slots?date=${day}&clinicMedicalServiceId=${p2.id}`, null, pat);
  const bk = await j('POST', '/appointments', { doctorId: idB, clinicMedicalServiceId: p2.id, dateTime: slotsB.d.slots[0].start }, pat);
  ok('patient books in clinic 2', bk.s === 201, bk.s);
  const slotsA = await j('GET', `/doctors/${idA}/slots?date=${day}&clinicMedicalServiceId=${p1.id}`, null, pat);
  const bkA = await j('POST', '/appointments', { doctorId: idA, clinicMedicalServiceId: p1.id, dateTime: slotsA.d.slots[2].start }, pat);
  ok('patient books in clinic 1', bkA.s === 201, bkA.s);

  const lA = await j('GET', '/appointments?limit=50', null, docA);
  const foreign = lA.d.data.find((a) => a.id === bk.d.id), own = lA.d.data.find((a) => a.id === bkA.d.id);
  ok('doctor A sees the clinic 2 appointment', !!foreign);
  ok('foreign appointment shows its clinic', foreign?.doctor.clinic?.shortName && foreign.doctor.clinic.id === 2, JSON.stringify(foreign?.doctor));
  ok('foreign appointment is not editable', foreign?.editable === false);
  ok('own appointment is editable', own?.editable === true);
  ok('clinic filter works', (await j('GET', '/appointments?clinicId=2', null, docA)).d.data.every((a) => a.doctor.clinicId === 2));
  const lAs = await j('GET', '/appointments?limit=50', null, asA);
  ok('assistant sees both clinics', lAs.d.data.some((a) => a.id === bk.d.id) && lAs.d.data.some((a) => a.id === bkA.d.id));
  ok('assistant: foreign not editable, own editable', lAs.d.data.find((a) => a.id === bk.d.id).editable === false && lAs.d.data.find((a) => a.id === bkA.d.id).editable === true);
  ok('doctor A can read foreign appointment by id', (await j('GET', `/appointments/${bk.d.id}`, null, docA)).s === 200);

  for (const [who, tok] of [['doctor A', docA], ['assistant A', asA]]) {
    ok(who + ' cannot confirm foreign', (await j('PATCH', `/appointments/${bk.d.id}/confirm`, undefined, tok)).s === 404);
    ok(who + ' cannot cancel foreign', (await j('PATCH', `/appointments/${bk.d.id}/cancel`, undefined, tok)).s === 404);
  }
  ok('doctor A cannot complete foreign', (await j('PATCH', `/appointments/${bk.d.id}/complete`, undefined, docA)).s === 404);
  ok('doctor B confirms own', (await j('PATCH', `/appointments/${bk.d.id}/confirm`, undefined, docB)).s === 200);
  ok('doctor B sees only his appointments editable', (await j('GET', '/appointments?limit=50', null, docB)).d.data.filter((a) => a.doctorId === idB).every((a) => a.editable));
  ok('assistant A can confirm own clinic', (await j('PATCH', `/appointments/${bkA.d.id}/confirm`, undefined, asA)).s === 200);
  ok('admin editable everywhere', (await j('GET', '/appointments?limit=50', null, admin)).d.data.every((a) => a.editable));

  // patients: contact data shared, medical data is not
  const pl = await j('GET', '/patients?search=Pacient', null, docB);
  ok('doctor B finds the patient', pl.d.data.some((p) => p.id === pid));
  const pA = await j('GET', '/patients?search=Pacient', null, asA);
  ok('assistant A finds a patient who booked in clinic 2', pA.d.data.some((p) => p.id === pid));
  ok('assistant list hides national id', pA.d.data.every((p) => p.nationalId === undefined));
  ok('doctor A opens a patient from the other clinic (contact)', (await j('GET', `/patients/${pid}`, null, docA)).s === 200);
  // patient also has a clinic 1 appointment, so make a patient who only booked in clinic 2
  await j('POST', '/auth/register', { email: 'pat2@test.local', password: 'Parola12345!', firstName: 'Ana', lastName: 'Doar2', phoneNo: '0744000000', gdprConsent: true });
  const pat2 = await login('pat2@test.local'); const pid2 = (await j('GET', '/users/me', null, pat2)).d.patient.id;
  const b2 = await j('POST', '/appointments', { doctorId: idB, clinicMedicalServiceId: p2.id, dateTime: slotsB.d.slots[4].start }, pat2);
  ok('patient 2 books in clinic 2', b2.s === 201, b2.s);
  ok('doctor A sees patient 2 contact', (await j('GET', `/patients/${pid2}`, null, docA)).s === 200);
  ok('doctor A blocked from patient 2 record', (await j('GET', `/medical-records/patient/${pid2}`, null, docA)).s === 403);
  ok('doctor A blocked from patient 2 treatments', (await j('GET', `/treatments?patientId=${pid2}`, null, docA)).s === 403);
  ok('doctor A sees no payments of patient 2', (await j('GET', `/payments?patientId=${pid2}`, null, docA)).d.total === 0);
  ok('doctor B can read patient 2 record', (await j('GET', `/medical-records/patient/${pid2}`, null, docB)).s === 200);
  ok('assistant blocked from any record', (await j('GET', `/medical-records/patient/${pid2}`, null, asA)).s === 403);
  ok('patient still sees only own appointments', (await j('GET', '/appointments', null, pat2)).d.total === 1);
  ok('medicalAccess false for doctor A on patient 2', (await j('GET', `/patients/${pid2}`, null, docA)).d.medicalAccess === false);
  ok('medicalAccess true for doctor B on patient 2', (await j('GET', `/patients/${pid2}`, null, docB)).d.medicalAccess === true);
  ok('medicalAccess false for assistant', (await j('GET', `/patients/${pid2}`, null, asA)).d.medicalAccess === false);
  console.log(`RESULT pass=${pass} fail=${fail}`);
  await db.end();
  return fail;
}
