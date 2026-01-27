import { readFileSync } from 'fs';
import path from 'path';
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';

config({ path: '.env' });
config({ path: '../.env' });

async function main() {
  const prisma = new PrismaClient();
  const sqlPath =
    process.env.VOCAB_SQL_PATH ||
    path.join(__dirname, '..', 'prisma', 'seeds', 'german_vocabulary_postgres.sql');
  const sql = readFileSync(sqlPath, 'utf8');

  const statements = sql
    .split(/;[\r\n]+/g)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  console.info(`Running SQL import from ${sqlPath} (${statements.length} statements)...`);

  for (const statement of statements) {
    await prisma.$executeRawUnsafe(statement);
  }

  await prisma.$disconnect();
  console.info('Import completed.');
}

main().catch((error) => {
  console.error('SQL import failed', error);
  process.exit(1);
});
