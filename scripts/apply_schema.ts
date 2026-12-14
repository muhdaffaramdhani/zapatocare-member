import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

function loadLocalEnv(): void {
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;

    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      const val = line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

async function main(): Promise<void> {
  loadLocalEnv();
  const conn = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();
  if (!conn) {
    throw new Error('DIRECT_URL atau DATABASE_URL belum disetel di .env.local');
  }

  const schemaPath = path.resolve(process.cwd(), 'supabase/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const client = new Client({
    connectionString: conn,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  try {
    await client.query(sql);
    const tablesRes = await client.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public' order by tablename"
    );
    const funcsRes = await client.query<{ proname: string }>(
      "select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and proname in ('catat_transaksi', 'terbitkan_kartu') order by proname"
    );
    console.log('✓ schema.sql berhasil diterapkan.');
    console.log('• Tabel public:', tablesRes.rows.map((r) => r.tablename).join(', '));
    console.log('• Fungsi atomik:', funcsRes.rows.map((r) => r.proname).join(', '));
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
