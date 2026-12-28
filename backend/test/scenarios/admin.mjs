import { createRequire } from 'node:module';
export default async function (B, BE, dbUrl) {
  const { Client } = createRequire(BE + '/package.json')('pg');
  const db = new Client({ connectionString: dbUrl }); await db.connect();
  let pass = 0, fail = 0;
  const j = async (m, p, body, tok) => { const r = await fetch(B + p, { method: m, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let d; try { d = await r.json(); } catch { d = null; } return { s: r.status, d }; };
  const ok = (name, cond, extra) => { cond ? pass++ : (fail++, console.log('FAIL', name, extra ?? '')); };
  const admin = (await j('POST', '/auth/login', { email: 'admin@test.local', password: 'Admin12345!' })).d.accessToken;
  const me = (await j('GET', '/users/me', null, admin)).d;
  // invitations
  const iv = await j('POST', '/invitations', { email: 'new.doc@test.local', role: 'DOCTOR', clinicId: 1 }, admin); ok('invite doctor', iv.s === 201, iv.s);
  const ivA = await j('POST', '/invitations', { email: 'new.admin@test.local', role: 'ADMIN' }, admin); ok('invite admin without clinic', ivA.s === 201, `${ivA.s} ${JSON.stringify(ivA.d)}`);
  const dup = await j('POST', '/invitations', { email: 'new.doc@test.local', role: 'DOCTOR', clinicId: 1 }, admin); console.log('dup invite status', dup.s);
  const noClinic = await j('POST', '/invitations', { email: 'x@test.local', role: 'DOCTOR' }, admin); ok('doctor invite needs clinic', noClinic.s === 400, noClinic.s);
  const li = await j('GET', '/invitations', null, admin); ok('list shape', li.d.every((i) => i.email && i.role && i.expiresAt !== undefined && 'usedAt' in i && 'clinicId' in i), JSON.stringify(li.d[0]));
  const rv = await j('DELETE', `/invitations/${li.d.find((i) => i.email === 'new.doc@test.local').id}`, undefined, admin); ok('revoke', rv.s === 200, rv.s);
  // users
  const us = await j('GET', '/users?limit=20&page=1', null, admin); ok('users paged', us.d.total >= 1 && us.d.data[0].email && 'active' in us.d.data[0] && us.d.data[0].createdAt, JSON.stringify(us.d).slice(0, 200));
  ok('users role filter', (await j('GET', '/users?role=ADMIN', null, admin)).d.data.every((u) => u.role === 'ADMIN'));
  await j('POST', '/auth/register', { email: 'tmp@test.local', password: 'Parola12345!', firstName: 'T', lastName: 'Tmp', phoneNo: '0722000000', gdprConsent: true });
  const tmp = (await j('GET', '/users?search=tmp@', null, admin)).d.data[0];
  ok('deactivate user', (await j('PATCH', `/users/${tmp.id}/active`, { active: false }, admin)).s === 200);
  ok('deactivated cannot login', (await j('POST', '/auth/login', { email: 'tmp@test.local', password: 'Parola12345!' })).s >= 400);
  ok('reactivate', (await j('PATCH', `/users/${tmp.id}/active`, { active: true }, admin)).s === 200);
  // clinics
  const cl = await j('GET', '/clinics', null, admin); ok('clinic shape', cl.d[0].street && cl.d[0].phoneNo && cl.d[0].city.id, JSON.stringify(cl.d[0]));
  const cities = await j('GET', '/geo/cities', null, admin); ok('cities', cities.d.length > 0 && cities.d[0].id);
  const nc = await j('POST', '/clinics', { cityId: cities.d[0].id, shortName: 'TST', name: 'Clinica Test', street: 'Strada', streetNo: '1', postalCode: '700000', phoneNo: '0232000000', email: 'tst@test.local' }, admin); ok('create clinic', nc.s === 201, `${nc.s} ${JSON.stringify(nc.d)}`);
  const dupc = await j('POST', '/clinics', { cityId: cities.d[0].id, shortName: 'TST', name: 'Clinica Test 2', street: 'Strada', streetNo: '1', postalCode: '700000', phoneNo: '0232000000', email: 'tst2@test.local' }, admin); console.log('dup clinic status', dupc.s);
  ok('edit clinic', (await j('PATCH', `/clinics/${nc.d.id}`, { name: 'Clinica Test Noua', cityId: cities.d[0].id, shortName: 'TST', street: 'S', streetNo: '2', postalCode: '1', phoneNo: '0232000001', email: 'tst@test.local' }, admin)).s === 200);
  // services and prices
  const sv = await j('POST', '/medical-services', { name: 'Serviciu test', description: 'desc', estimatedDurationMin: 45 }, admin); ok('create service', sv.s === 201, `${sv.s} ${JSON.stringify(sv.d)}`);
  const cat = await j('GET', '/medical-services', null, admin); ok('catalog shape', cat.d.every((s) => s.name && s.estimatedDurationMin && 'specialization' in s));
  ok('edit service', (await j('PATCH', `/medical-services/${sv.d.id}`, { name: 'Serviciu test 2', description: 'd', estimatedDurationMin: 50 }, admin)).s === 200);
  ok('set price', (await j('PUT', `/clinics/${nc.d.id}/services/${sv.d.id}`, { price: 123.5 }, admin)).s === 200);
  const pl = await j('GET', `/clinics/${nc.d.id}/services`, null, admin); ok('price list shows it', pl.d.some((p) => p.medicalService.id === sv.d.id && Number(p.price) === 123.5));
  ok('change price', (await j('PUT', `/clinics/${nc.d.id}/services/${sv.d.id}`, { price: 99 }, admin)).s === 200);
  const dsc = await j('DELETE', `/medical-services/${sv.d.id}`, undefined, admin); console.log('delete service with price status', dsc.s);
  ok('remove price', (await j('DELETE', `/clinics/${nc.d.id}/services/${sv.d.id}`, undefined, admin)).s === 200);
  ok('delete service', (await j('DELETE', `/medical-services/${sv.d.id}`, undefined, admin)).s === 200);
  ok('delete empty clinic', (await j('DELETE', `/clinics/${nc.d.id}`, undefined, admin)).s === 200);
  const spec = (await db.query(`SELECT ms."_fk_SpecializationId" s FROM "MedicalService" ms WHERE ms."_fk_SpecializationId" IS NOT NULL LIMIT 1`)).rows[0].s;
  const target = cl.d.find((c) => c.id !== 1) ?? cl.d[0];
  await j('POST', '/invitations', { email: 'd2@test.local', role: 'DOCTOR', clinicId: target.id }, admin);
  const tk = (await db.query(`SELECT "AccountInvitationToken" t FROM "AccountInvitation" ORDER BY "_pk_AccountInvitationId" DESC LIMIT 1`)).rows[0].t;
  ok('doctor accepts', (await j('POST', '/invitations/accept', { token: tk, password: 'Parola12345!', firstName: 'D', lastName: 'Two', phoneNo: '0722000000', gdprConsent: true, specializationId: spec })).s === 201);
  const dl = await j('DELETE', `/clinics/${target.id}`, undefined, admin); console.log('delete clinic with doctor status', dl.s);
  ok('clinic with doctor not deletable', dl.s === 409, dl.s);
  // permissions
  const pat = (await j('POST', '/auth/login', { email: 'tmp@test.local', password: 'Parola12345!' })).d.accessToken;
  for (const [m, p] of [['GET', '/invitations'], ['GET', '/users'], ['POST', '/clinics'], ['POST', '/medical-services']]) ok('patient blocked ' + p, (await j(m, p, m === 'POST' ? {} : null, pat)).s === 403);
  console.log(`RESULT pass=${pass} fail=${fail}`);
  await db.end();
  return fail;
}
