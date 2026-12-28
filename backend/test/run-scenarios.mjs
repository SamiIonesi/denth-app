// End-to-end scenarios against the real API and a real PostgreSQL.
//
//   DATABASE_URL=postgresql://user:pass@localhost:5432/postgres npm run test:scenarios
//
// For each file in test/scenarios/ it creates a fresh database, applies every migration, seeds the
// admin account, starts the built server (run `npm run build` first), runs the scenario and drops
// the database again. The role in DATABASE_URL needs the CREATEDB permission.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { Client } = createRequire(BE + '/package.json')('pg');

const adminUrl = process.env.DATABASE_URL;
if (!adminUrl) throw new Error('DATABASE_URL is required.');
const PORT = process.env.SCENARIO_PORT ?? '3999';
const WEBHOOK_SECRET = 'whsec_test_secret';
process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;

const withDb = (name) => {
  const url = new URL(adminUrl);
  url.pathname = '/' + name;
  return url.toString();
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer(base) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + '/health')).ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(500);
  }
  throw new Error('The server did not start in time.');
}

async function prepareDatabase(name) {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${name}"`);
  await admin.end();

  const db = new Client({ connectionString: withDb(name) });
  await db.connect();
  const dirs = fs.readdirSync(path.join(BE, 'prisma/migrations')).sort();
  for (const dir of dirs) {
    const file = path.join(BE, 'prisma/migrations', dir, 'migration.sql');
    if (fs.existsSync(file)) await db.query(fs.readFileSync(file, 'utf8'));
  }
  await db.end();
}

async function dropDatabase(name) {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await admin.end();
}

async function runScenario(file) {
  const name = 'denth_scn_' + file.replace(/\W/g, '_').toLowerCase();
  const url = withDb(name);
  const base = `http://localhost:${PORT}`;
  const env = {
    ...process.env,
    DATABASE_URL: url,
    JWT_ACCESS_SECRET: 'test_access_secret_test_access_secret',
    JWT_REFRESH_SECRET: 'test_refresh_secret_test_refresh_secret',
    JWT_ACCESS_EXPIRES_IN: '900',
    JWT_REFRESH_EXPIRES_IN: '604800',
    ADMIN_EMAIL: 'admin@test.local',
    ADMIN_PASSWORD: 'Admin12345!',
    THROTTLE_DISABLED: 'true',
    PORT,
    NODE_ENV: 'development',
    UPLOAD_DIR: path.join(BE, 'uploads_scenarios'),
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
  };
  delete env.STRIPE_SECRET_KEY;
  delete env.S3_BUCKET;

  await prepareDatabase(name);
  const seed = spawnSync('node', ['dist/src/seed/seed.js'], { cwd: BE, env, encoding: 'utf8' });
  if (seed.status !== 0) throw new Error('Seed failed:\n' + seed.stdout + seed.stderr);

  const server = spawn('node', ['dist/src/main.js'], { cwd: BE, env });
  let log = '';
  server.stdout.on('data', (d) => (log += d));
  server.stderr.on('data', (d) => (log += d));
  let failures = 1;
  try {
    await waitForServer(base);
    const scenario = await import(path.join(BE, 'test/scenarios', file));
    failures = await scenario.default(base, BE, url);
  } catch (error) {
    console.log('SCENARIO CRASH', error);
    console.log(log.split('\n').filter((l) => /ERROR|Exception/i.test(l)).slice(-15).join('\n'));
  } finally {
    server.kill();
    await sleep(300);
    await dropDatabase(name);
  }
  return failures;
}

const files = fs.readdirSync(path.join(BE, 'test/scenarios')).filter((f) => f.endsWith('.mjs')).sort();
let failed = 0;
for (const file of files) {
  console.log(`\n=== ${file}`);
  failed += (await runScenario(file)) ? 1 : 0;
}
fs.rmSync(path.join(BE, 'uploads_scenarios'), { recursive: true, force: true });
console.log(failed ? `\n${failed} scenario file(s) failed.` : '\nAll scenarios passed.');
process.exit(failed ? 1 : 0);
