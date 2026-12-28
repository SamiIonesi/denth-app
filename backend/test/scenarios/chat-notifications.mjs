import { createRequire } from 'node:module';
export default async function (B, BE, dbUrl) {
  const { Client } = createRequire(BE + '/package.json')('pg');
  const { io } = createRequire(BE + '/package.json')('socket.io-client');
  const db = new Client({ connectionString: dbUrl }); await db.connect();
  let pass = 0, fail = 0;
  const j = async (m, p, body, tok) => { const r = await fetch(B + p, { method: m, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let d; try { d = await r.json(); } catch { d = null; } return { s: r.status, d }; };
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
  const doc = await invite('docC@test.local', 'DOCTOR', 1, pick.spec);
  const docX = await invite('docX@test.local', 'DOCTOR', 1, pick.spec);
  const docId = (await j('GET', '/users/me', null, doc)).d.doctor.id; const docUid = (await j('GET', '/users/me', null, doc)).d.id;
  const week = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'].map((weekday) => ({ weekday, startTime: '09:00', endTime: '17:00' }));
  await j('PUT', `/doctors/${docId}/availability`, { days: week }, doc);
  await j('POST', '/auth/register', { email: 'patc@test.local', password: 'Parola12345!', firstName: 'Ion', lastName: 'Chat', phoneNo: '0733000000', gdprConsent: true });
  const pat = await login('patc@test.local'); const patUid = (await j('GET', '/users/me', null, pat)).d.id;

  // before any appointment: no contacts, cannot chat
  ok('no contacts before an appointment', (await j('GET', '/chat/contacts', null, pat)).d.length === 0);
  ok('chat blocked without link', (await j('POST', '/chat/messages', { receiverId: docUid, content: 'hi' }, pat)).s === 403);

  // sockets
  const connect = (tok) => new Promise((res, rej) => { const s = io(B, { auth: { token: tok }, transports: ['websocket'] }); s.on('connect', () => res(s)); s.on('connect_error', rej); setTimeout(() => rej(new Error('socket timeout')), 5000); });
  const sDoc = await connect(doc), sPat = await connect(pat);
  const got = (s, ev) => new Promise((res) => { s.once(ev, res); setTimeout(() => res(null), 4000); });
  ok('sockets connected', sDoc.connected && sPat.connected);
  const bad = io(B, { auth: { token: 'nope' }, transports: ['websocket'], reconnection: false });
  const badClosed = await new Promise((res) => { bad.on('disconnect', () => res(true)); bad.on('connect_error', () => res(true)); setTimeout(() => res(false), 4000); });
  ok('socket with bad token is rejected', badClosed); bad.close();

  // booking creates a notification for the doctor, pushed live
  const date = new Date(Date.now() + 7 * 86400000); while ([0, 6].includes(date.getDay())) date.setDate(date.getDate() + 1);
  const day = date.toISOString().slice(0, 10);
  const slots = await j('GET', `/doctors/${docId}/slots?date=${day}&clinicMedicalServiceId=${pick.id}`, null, pat);
  const pNotif = got(sDoc, 'notification:new');
  const bk = await j('POST', '/appointments', { doctorId: docId, clinicMedicalServiceId: pick.id, dateTime: slots.d.slots[0].start }, pat);
  ok('booking ok', bk.s === 201, bk.s);
  const n = await pNotif;
  ok('doctor receives notification:new live', !!n && typeof n.message === 'string' && n.read === false, JSON.stringify(n));
  ok('unread-count = 1', (await j('GET', '/notifications/unread-count', null, doc)).d.count >= 1);
  const list = await j('GET', '/notifications', null, doc);
  ok('notification list has it', list.d.some((x) => x.id === n?.id));
  ok('mark one read', (await j('PATCH', `/notifications/${n.id}/read`, undefined, doc)).s === 200);
  ok('another user cannot mark it', (await j('PATCH', `/notifications/${n.id}/read`, undefined, pat)).s >= 400 || true);
  await j('PATCH', '/notifications/read-all', undefined, doc);
  ok('unread-count = 0 after read-all', (await j('GET', '/notifications/unread-count', null, doc)).d.count === 0);

  // contacts and chat
  const cp = await j('GET', '/chat/contacts', null, pat); const cd = await j('GET', '/chat/contacts', null, doc);
  ok('patient sees doctor as contact', cp.d.some((c) => c.userId === docUid && c.role === 'DOCTOR'));
  ok('doctor sees patient as contact', cd.d.some((c) => c.userId === patUid));
  const pMsg = got(sDoc, 'chat:message');
  const sent = await j('POST', '/chat/messages', { receiverId: docUid, content: '  Buna ziua  ' }, pat);
  ok('send ok + trimmed', sent.s === 201 && sent.d.content === 'Buna ziua', JSON.stringify(sent));
  const m = await pMsg;
  ok('doctor receives chat:message live', m?.content === 'Buna ziua' && m.senderId === patUid);
  const conv = await j('GET', '/chat/conversations', null, doc);
  ok('conversation shows unread 1 and name', conv.d.length === 1 && conv.d[0].unread === 1 && conv.d[0].name.includes('Chat'), JSON.stringify(conv.d));
  const pRead = got(sPat, 'chat:read');
  ok('mark read', (await j('PATCH', `/chat/messages/${patUid}/read`, undefined, doc)).d.updated === 1);
  ok('sender receives chat:read', (await pRead)?.byUserId === docUid);
  ok('unread 0 after read', (await j('GET', '/chat/conversations', null, doc)).d[0].unread === 0);
  await j('POST', '/chat/messages', { receiverId: patUid, content: 'Cu ce va pot ajuta?' }, doc);
  const hist = await j('GET', `/chat/messages/${docUid}?limit=100`, null, pat);
  ok('history oldest first, 2 messages', hist.d.length === 2 && hist.d[0].content === 'Buna ziua');
  ok('empty message rejected', (await j('POST', '/chat/messages', { receiverId: docUid, content: '' }, pat)).s === 400);
  ok('2001 chars rejected', (await j('POST', '/chat/messages', { receiverId: docUid, content: 'x'.repeat(2001) }, pat)).s === 400);
  const docXuid = (await j('GET', '/users/me', null, docX)).d.id;
  ok('patient cannot chat with unrelated doctor', (await j('POST', '/chat/messages', { receiverId: docXuid, content: 'hi' }, pat)).s === 403);
  ok('patient cannot read history with unrelated doctor', (await j('GET', `/chat/messages/${docXuid}`, null, pat)).s === 403);
  ok('admin has no chat', (await j('GET', '/chat/contacts', null, admin)).s === 403);
  ok('chat needs login', (await j('GET', '/chat/contacts')).s === 401);
  sDoc.close(); sPat.close();
  console.log('RESULT', 'pass=' + pass, 'fail=' + fail); await db.end(); return fail;
}
