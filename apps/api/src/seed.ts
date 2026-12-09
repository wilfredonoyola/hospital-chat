import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Argon2PasswordHasher } from './common/password-hasher';
import { buildTypeOrmOptions } from './database/typeorm.options';
import { pinProblem } from './users/pin-policy';

/**
 * Initial data. Idempotent: can be run as many times as needed without
 * duplicating anything (ON CONFLICT DO NOTHING). Never overwrites existing
 * data: if the admin already exists, its password is left untouched.
 *
 * Usage: npm run migration:run && npm run seed
 */

if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const env = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: z.url(),
    ADMIN_EMAIL: z.email().transform((email) => email.toLowerCase()),
    ADMIN_PASSWORD: z.string().min(12, 'ADMIN_PASSWORD must be at least 12 characters'),
  })
  .parse(process.env);

const DEPARTMENTS = [
  { name: 'Emergency', description: '24-hour emergency care' },
  { name: 'ICU', description: 'Intensive care unit' },
  { name: 'Pharmacy', description: 'Medication dispensing and control' },
  { name: 'Laboratory', description: 'Clinical analysis' },
  { name: 'Pediatrics', description: 'Pediatric inpatient care' },
];

// Non-production only. PINs that meet the policy (no sequences or repeats).
const DEMO_STAFF = [
  {
    code: 'SUP001',
    name: 'Carla Rivas',
    role: 'SUPERVISOR',
    pin: '7391',
    areas: ['Emergency', 'ICU'],
  },
  { code: 'ENF001', name: 'Ana Martínez', role: 'STAFF', pin: '2580', areas: ['Emergency'] },
  {
    code: 'ENF002',
    name: 'Luis Hernández',
    role: 'STAFF',
    pin: '4826',
    areas: ['ICU', 'Pediatrics'],
  },
  { code: 'FAR001', name: 'Sofía Campos', role: 'STAFF', pin: '6153', areas: ['Pharmacy'] },
];

async function seed() {
  const hasher = new Argon2PasswordHasher();
  const dataSource = await new DataSource(buildTypeOrmOptions(env.DATABASE_URL)).initialize();

  try {
    const adminHash = await hasher.hash(env.ADMIN_PASSWORD);
    const staff = await Promise.all(
      DEMO_STAFF.map(async (person) => {
        const problem = pinProblem(person.pin);
        if (problem) throw new Error(`PIN for ${person.code}: ${problem}`);
        return { ...person, pinHash: await hasher.hash(person.pin) };
      }),
    );

    await dataSource.transaction(async (manager) => {
      for (const department of DEPARTMENTS) {
        await manager.query(
          `INSERT INTO departments (name, description) VALUES ($1, $2)
           ON CONFLICT ((lower(name))) DO NOTHING`,
          [department.name, department.description],
        );
      }

      await manager.query(
        `INSERT INTO users (full_name, role, email, password_hash)
         VALUES ('Administrator', 'ADMIN', $1, $2)
         ON CONFLICT (email) DO NOTHING`,
        [env.ADMIN_EMAIL, adminHash],
      );

      if (env.NODE_ENV === 'production') {
        return;
      }

      for (const person of staff) {
        await manager.query(
          `INSERT INTO users (full_name, role, staff_code, pin_hash)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (staff_code) DO NOTHING`,
          [person.name, person.role, person.code, person.pinHash],
        );
        await manager.query(
          `INSERT INTO department_members (user_id, department_id)
           SELECT u.id, d.id FROM users u, departments d
            WHERE u.staff_code = $1 AND d.name = ANY($2)
           ON CONFLICT DO NOTHING`,
          [person.code, person.areas],
        );
      }
    });

    console.log(`Seed done: ${DEPARTMENTS.length} departments, admin ${env.ADMIN_EMAIL}`);
    if (env.NODE_ENV !== 'production') {
      console.table(DEMO_STAFF.map(({ code, name, role, pin }) => ({ code, name, role, pin })));
    }
  } finally {
    await dataSource.destroy();
  }
}

seed().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
