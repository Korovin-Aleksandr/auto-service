import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

import { generateRandomString, hashPassword } from 'better-auth/crypto';
import pg from 'pg';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function readInputs() {
  let email = process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? '';
  let password = process.env.ADMIN_PASSWORD ?? '';
  let name = process.env.ADMIN_NAME?.trim() ?? '';

  if ((!email || !password) && stdin.isTTY) {
    const rl = createInterface({ input: stdin, output: stdout });
    try {
      if (!email) {
        email = (await rl.question('Admin email: ')).trim().toLowerCase();
      }
      if (!name) {
        name = (await rl.question('Admin name [Администратор]: ')).trim();
      }
      if (!password) {
        password = await rl.question('Admin password (8-128 chars): ');
      }
    } finally {
      rl.close();
    }
  }

  return {
    email,
    password,
    name: name || 'Администратор',
  };
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('Ошибка: не задана переменная окружения DATABASE_URL.');
    process.exit(1);
  }

  const { email, password, name } = await readInputs();

  if (!email || !emailPattern.test(email)) {
    console.error('Ошибка: укажите корректный ADMIN_EMAIL.');
    process.exit(1);
  }
  if (password.length < 8 || password.length > 128) {
    console.error('Ошибка: ADMIN_PASSWORD должен содержать от 8 до 128 символов.');
    process.exit(1);
  }
  if (name.length > 128) {
    console.error('Ошибка: ADMIN_NAME не должен превышать 128 символов.');
    process.exit(1);
  }

  const userId = generateRandomString(32);
  const accountId = generateRandomString(32);
  const passwordHash = await hashPassword(password);

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    await client.query('BEGIN');

    const existing = await client.query('SELECT id FROM "user" WHERE email = $1', [email]);
    if (existing.rowCount && existing.rowCount > 0) {
      await client.query('ROLLBACK');
      console.error(`Ошибка: пользователь с email ${email} уже существует.`);
      process.exit(1);
    }

    await client.query(
      `INSERT INTO "user" (id, name, email, email_verified, role, created_at, updated_at)
       VALUES ($1, $2, $3, true, 'admin', now(), now())`,
      [userId, name, email],
    );

    await client.query(
      `INSERT INTO "account" (id, account_id, provider_id, user_id, password, created_at, updated_at)
       VALUES ($1, $2, 'credential', $3, $4, now(), now())`,
      [accountId, userId, userId, passwordHash],
    );

    await client.query('COMMIT');
    console.log(`Администратор создан: ${email} (имя: ${name}, роль: admin, email подтверждён).`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Не удалось создать администратора.');
    if (error instanceof Error && error.message) {
      console.error(error.message);
    }
    process.exit(1);
  } finally {
    await client.end();
  }
}

await main();
