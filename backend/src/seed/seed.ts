/**
 * Seed script - creates the data a fresh database needs:
 *   - the first ADMIN account (from ADMIN_EMAIL / ADMIN_PASSWORD in .env)
 *   - Romania, its counties and a few cities
 *   - specializations, the medical service catalog
 *   - the three Dentalis clinics with placeholder address data, opening
 *     hours and a price list
 * It is idempotent: running it again never creates duplicates.
 *
 * Run with:  npm run seed
 */
import 'dotenv/config';
import * as argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const COUNTIES: [string, string][] = [
  ['AB', 'Alba'],
  ['AR', 'Arad'],
  ['AG', 'Argeș'],
  ['BC', 'Bacău'],
  ['BH', 'Bihor'],
  ['BN', 'Bistrița-Năsăud'],
  ['BT', 'Botoșani'],
  ['BV', 'Brașov'],
  ['BR', 'Brăila'],
  ['B', 'București'],
  ['BZ', 'Buzău'],
  ['CS', 'Caraș-Severin'],
  ['CL', 'Călărași'],
  ['CJ', 'Cluj'],
  ['CT', 'Constanța'],
  ['CV', 'Covasna'],
  ['DB', 'Dâmbovița'],
  ['DJ', 'Dolj'],
  ['GL', 'Galați'],
  ['GR', 'Giurgiu'],
  ['GJ', 'Gorj'],
  ['HR', 'Harghita'],
  ['HD', 'Hunedoara'],
  ['IL', 'Ialomița'],
  ['IS', 'Iași'],
  ['IF', 'Ilfov'],
  ['MM', 'Maramureș'],
  ['MH', 'Mehedinți'],
  ['MS', 'Mureș'],
  ['NT', 'Neamț'],
  ['OT', 'Olt'],
  ['PH', 'Prahova'],
  ['SM', 'Satu Mare'],
  ['SJ', 'Sălaj'],
  ['SB', 'Sibiu'],
  ['SV', 'Suceava'],
  ['TR', 'Teleorman'],
  ['TM', 'Timiș'],
  ['TL', 'Tulcea'],
  ['VS', 'Vaslui'],
  ['VL', 'Vâlcea'],
  ['VN', 'Vrancea'],
];

const CITIES: [string, string][] = [
  ['IS', 'Iași'],
  ['SV', 'Suceava'],
  ['SV', 'Gura Humorului'],
  ['SV', 'Rădăuți'],
  ['B', 'București'],
  ['CJ', 'Cluj-Napoca'],
  ['TM', 'Timișoara'],
  ['BV', 'Brașov'],
  ['CT', 'Constanța'],
];

const SPECIALIZATIONS: [string, string][] = [
  [
    'Stomatologie generală',
    'Consultații, tratamente de bază și profilaxie dentară.',
  ],
  ['Ortodonție', 'Corectarea poziției dinților și a mușcăturii.'],
  ['Endodonție', 'Tratamentul de canal și al pulpei dentare.'],
  [
    'Parodontologie',
    'Tratamentul gingiilor și al țesuturilor de susținere a dinților.',
  ],
  [
    'Chirurgie dento-alveolară',
    'Extracții complexe și intervenții chirurgicale orale.',
  ],
  ['Implantologie', 'Înlocuirea dinților lipsă cu implanturi dentare.'],
  ['Protetică dentară', 'Coroane, punți și proteze dentare.'],
  ['Pedodonție', 'Stomatologie pentru copii.'],
];

// [name, description, minutes, price in RON, specialization or null]
const SERVICES: [string, string, number, number, string | null][] = [
  [
    'Consultație stomatologică',
    'Examinare clinică și plan de tratament.',
    30,
    150,
    null,
  ],
  [
    'Detartraj și periaj profesional',
    'Îndepărtarea tartrului și a plăcii bacteriene.',
    45,
    250,
    'Stomatologie generală',
  ],
  [
    'Obturație compozit',
    'Tratamentul cariei cu material compozit.',
    45,
    300,
    'Stomatologie generală',
  ],
  [
    'Tratament de canal',
    'Tratament endodontic al unui dinte.',
    90,
    600,
    'Endodonție',
  ],
  [
    'Extracție dentară simplă',
    'Extracția unui dinte fără complicații.',
    30,
    200,
    'Chirurgie dento-alveolară',
  ],
  [
    'Albire dentară',
    'Albire profesională în cabinet.',
    60,
    800,
    'Stomatologie generală',
  ],
  [
    'Consultație ortodontică',
    'Evaluare pentru aparat dentar.',
    30,
    150,
    'Ortodonție',
  ],
  [
    'Consultație implantologie',
    'Evaluare și plan pentru implant dentar.',
    30,
    200,
    'Implantologie',
  ],
];

// Placeholder data - edit through PATCH /clinics/:id after the first start.
const CLINICS: { shortName: string; name: string; city: string }[] = [
  { shortName: 'DNT-IS', name: 'Dentalis Iași', city: 'Iași' },
  {
    shortName: 'DNT-GH',
    name: 'Dentalis Gura Humorului',
    city: 'Gura Humorului',
  },
  { shortName: 'DNT-SV', name: 'Dentalis Suceava', city: 'Suceava' },
];

const WEEKDAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
] as const;
const time = (hhmm: string) => new Date(`1970-01-01T${hhmm}:00.000Z`);

async function main() {
  // ---- first admin
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error(
      'Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env first.',
    );
  }
  if (password.length < 8)
    throw new Error('ADMIN_PASSWORD needs 8+ characters.');

  const existingAdmin = await prisma.user.findUnique({ where: { email } });
  if (!existingAdmin) {
    await prisma.user.create({
      data: {
        email,
        passwordHash: await argon2.hash(password),
        role: 'ADMIN',
        emailVerified: true,
        gdprConsent: true,
        gdprConsentDate: new Date(),
      },
    });
    console.log(`Admin created: ${email}`);
  } else {
    console.log(`Admin already exists: ${email}`);
  }

  // ---- geography
  let ro = await prisma.country.findFirst({ where: { code: 'ROU' } });
  if (!ro)
    ro = await prisma.country.create({
      data: { name: 'România', code: 'ROU' },
    });

  const countyId = new Map<string, number>();
  for (const [code, name] of COUNTIES) {
    let county = await prisma.county.findFirst({
      where: { countryId: ro.id, code },
    });
    if (!county)
      county = await prisma.county.create({
        data: { countryId: ro.id, code, name },
      });
    countyId.set(code, county.id);
  }
  const cityId = new Map<string, number>();
  for (const [countyCode, name] of CITIES) {
    let city = await prisma.city.findFirst({
      where: { name, countyId: countyId.get(countyCode)! },
    });
    if (!city)
      city = await prisma.city.create({
        data: { name, countyId: countyId.get(countyCode)! },
      });
    cityId.set(name, city.id);
  }

  // ---- specializations and services
  const specId = new Map<string, number>();
  for (const [name, description] of SPECIALIZATIONS) {
    let spec = await prisma.specialization.findFirst({ where: { name } });
    if (!spec)
      spec = await prisma.specialization.create({
        data: { name, description },
      });
    specId.set(name, spec.id);
  }
  const serviceId = new Map<string, number>();
  for (const [name, description, minutes, , spec] of SERVICES) {
    let service = await prisma.medicalService.findFirst({ where: { name } });
    if (!service) {
      service = await prisma.medicalService.create({
        data: {
          name,
          description,
          estimatedDurationMin: minutes,
          specializationId: spec ? specId.get(spec) : null,
        },
      });
    }
    serviceId.set(name, service.id);
  }

  // ---- clinics (+ opening hours and price list)
  for (const c of CLINICS) {
    let clinic = await prisma.clinic.findUnique({
      where: { shortName: c.shortName },
    });
    if (!clinic) {
      clinic = await prisma.clinic.create({
        data: {
          shortName: c.shortName,
          name: c.name,
          cityId: cityId.get(c.city)!,
          street: 'Strada Exemplu',
          streetNo: '1',
          postalCode: '000000',
          phoneNo: '0000000000',
          email: `${c.shortName.toLowerCase()}@example.com`,
        },
      });
      await prisma.clinicSchedule.createMany({
        data: WEEKDAYS.map((weekday) => ({
          clinicId: clinic!.id,
          weekday,
          openTime: time('08:00'),
          closeTime: time('20:00'),
        })),
      });
      console.log(`Clinic created: ${c.name}`);
    }
    for (const [name, , , price] of SERVICES) {
      await prisma.clinicMedicalService.upsert({
        where: {
          clinicId_medicalServiceId: {
            clinicId: clinic.id,
            medicalServiceId: serviceId.get(name)!,
          },
        },
        create: {
          clinicId: clinic.id,
          medicalServiceId: serviceId.get(name)!,
          price,
        },
        update: {},
      });
    }
  }
  console.log('Seed finished.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
