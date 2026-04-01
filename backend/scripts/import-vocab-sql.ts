import { readFileSync } from 'fs';
import path from 'path';
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import { randomUUID } from 'crypto';

config({ path: '.env' });
config({ path: '../.env' });

async function main() {
  const prisma = new PrismaClient();
  // Ensure baseline language codes exist
  await ensureLanguages(prisma, ['ar', 'de', 'en', 'es', 'fa', 'fr']);
  const seedsDir = path.join(__dirname, '..', 'prisma', 'seeds');
  const paths =
    process.env.VOCAB_SQL_PATH?.split(',').map((p) => p.trim()) ||
    fs
      .readdirSync(seedsDir)
      .filter(
        (f) =>
          f.endsWith('_multilang.sql') ||
          f.endsWith('_postgres.sql') ||
          f === 'german_vocabulary_4000_postgres.sql',
      )
      .sort()
      .map((f) => path.join(seedsDir, f));

  for (const sqlPath of paths) {
    const sql = readFileSync(sqlPath, 'utf8');
    // For large single-INSERT seeds, chunk to avoid multi-command parse errors
    if (sqlPath.endsWith('_postgres.sql')) {
      await importPostgresSeed(prisma, sqlPath, sql);
    } else {
      const cleaned = sql.replace(/^--.*$/gm, '');
      const statements = cleaned
        .split(/;\\s*[\\r\\n]+/g)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      console.info(
        `Running SQL import from ${sqlPath} (${statements.length} statements)...`,
      );
      for (const statement of statements) {
        await prisma.$executeRawUnsafe(statement);
      }
    }
  }

  await prisma.$disconnect();
  console.info('Import completed.');
}

main().catch((error) => {
  console.error('SQL import failed', error);
  process.exit(1);
});

async function importPostgresSeed(
  prisma: PrismaClient,
  sqlPath: string,
  sql: string,
) {
  const cleaned = sql.replace(/^--.*$/gm, '');
  const match = cleaned.match(
    /INSERT\s+INTO\s+[\w."-]+\s*\(([^)]+)\)\s*VALUES\s*(.+);/is,
  );
  if (!match) throw new Error(`Could not parse INSERT statement in ${sqlPath}`);

  const columnsRaw = match[1].trim();
  const columns = columnsRaw
    .split(',')
    .map((c) => c.replace(/"/g, '').trim())
    .filter(Boolean);

  const valuesRaw = match[2].replace(/\);\s*$/, ''); // strip trailing );

  // Split the VALUES list into per-row strings robustly
  const rowStrings: string[] = [];
  let start = 0;
  let inQuote = false;
  let depth = 0;
  for (let i = 0; i < valuesRaw.length; i++) {
    const ch = valuesRaw[i];
    const next = valuesRaw[i + 1];
    if (ch === "'" && next === "'") {
      i++; // skip escaped quote
      continue;
    }
    if (ch === "'") inQuote = !inQuote;
    if (inQuote) continue;
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (
      depth === 0 &&
      ch === ')' &&
      (next === ',' || i === valuesRaw.length - 1)
    ) {
      const slice = valuesRaw.slice(start, i + 1).trim();
      if (slice) rowStrings.push(slice);
      start = i + 2; // skip comma
    }
  }

  for (let i = 0; i < rowStrings.length; i++) {
    let row = rowStrings[i].trim();
    if (row.startsWith('(')) row = row.slice(1);
    if (row.endsWith(')')) row = row.slice(0, -1);

    // tokenize by commas outside quotes
    const values: string[] = [];
    let cur = '';
    let inQuote = false;
    for (let j = 0; j < row.length; j++) {
      const ch = row[j];
      const next = row[j + 1];
      if (ch === "'" && next === "'") {
        cur += "'";
        j++;
        continue;
      }
      if (ch === "'") {
        inQuote = !inQuote;
        continue;
      }
      if (ch === ',' && !inQuote) {
        values.push(cur.trim());
        cur = '';
        continue;
      }
      cur += ch;
    }
    if (cur.length) values.push(cur.trim());

    if (values.length !== columns.length) {
      console.error(
        `Row ${i + 1}: column/value length mismatch (${values.length} vs ${columns.length})`,
      );
      continue;
    }

    const record: any = {};
    values.forEach((v, idx) => {
      const col = columns[idx];
      if (col === 'id') return;
      let val: any = v;
      // strip casts
      if (typeof val === 'string' && val.includes('::'))
        val = val.split('::')[0];
      if (typeof val === 'string') val = val.trim();
      if (val === '') val = null;
      if (typeof val === 'string' && val.toUpperCase() === 'NULL') val = null;
      if (typeof val === 'string' && /^'.*'$/.test(val)) {
        val = val.slice(1, -1);
      }
      if (col === 'rank') val = Number(val);
      if ((col === 'createdAt' || col === 'updatedAt') && val) {
        const d = new Date(val);
        val = isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
      }
      if (col === 'languageCode' && !val) val = 'de';
      record[col] = val;
    });

    record.id = randomUUID();
    if (!record.languageCode) record.languageCode = 'de';
    if (!record.createdAt) record.createdAt = new Date().toISOString();
    if (!record.updatedAt) record.updatedAt = new Date().toISOString();

    await prisma.vocabulary.createMany({
      data: [record],
      skipDuplicates: true,
    });
  }
}

async function ensureLanguages(prisma: PrismaClient, codes: string[]) {
  if (!codes.length) return;
  const labelsByCode: Record<string, string> = {
    ar: 'العربية',
    de: 'Deutsch',
    en: 'English',
    es: 'Español',
    fa: 'فارسی',
    fr: 'Français',
  };
  const values = codes
    .map((c) => `('${c}', '${labelsByCode[c] ?? c}', true, NOW(), NOW())`)
    .join(', ');
  const sql = `INSERT INTO "LanguageConfig" ("code","label","active","createdAt","updatedAt") VALUES ${values} ON CONFLICT ("code") DO NOTHING;`;
  await prisma.$executeRawUnsafe(sql);
}
