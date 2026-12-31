import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Pool, PoolClient } from 'pg';
import { config } from '../config';

export interface DbRunner {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<{ changes: number }>;
}

/**
 * Converts PostgreSQL-style positional placeholders ($1, $2, ...) into SQLite `?`
 * placeholders while duplicating bound parameters if an index appears more than once.
 */
function convertPgToSqlite(sql: string, params: unknown[] = []): { sql: string; params: unknown[] } {
  const mappedParams: unknown[] = [];
  const convertedSql = sql.replace(/\$(\d+)/g, (_match, idxStr: string) => {
    const idx = Number(idxStr) - 1;
    if (idx < 0 || idx >= params.length) {
      throw new Error(`Missing SQL parameter $${idxStr}`);
    }
    mappedParams.push(params[idx]);
    return '?';
  });
  return { sql: convertedSql, params: mappedParams };
}

class SqliteRunner implements DbRunner {
  constructor(private readonly db: DatabaseSync) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const converted = convertPgToSqlite(sql, params);
    const stmt = this.db.prepare(converted.sql);
    return stmt.all(...(converted.params as (string | number | null | Uint8Array)[])) as T[];
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    const converted = convertPgToSqlite(sql, params);
    const stmt = this.db.prepare(converted.sql);
    const result = stmt.run(...(converted.params as (string | number | null | Uint8Array)[]));
    return { changes: Number(result.changes ?? 0) };
  }
}

class PostgresRunner implements DbRunner {
  constructor(private readonly client: Pool | PoolClient) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const res = await this.client.query(sql, params);
    return res.rows as T[];
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    const res = await this.client.query(sql, params);
    return { changes: res.rowCount ?? 0 };
  }
}

export class AppDatabase implements DbRunner {
  private pgPool: Pool | null = null;
  private sqliteDb: DatabaseSync | null = null;
  private runner!: DbRunner;
  public readonly engine: 'postgres' | 'sqlite';

  constructor(private readonly customSqlitePath?: string) {
    this.engine = config.databaseUrl ? 'postgres' : 'sqlite';
  }

  private readSchemaFile(filename: string): string {
    const localPath = path.join(__dirname, filename);
    if (fs.existsSync(localPath)) {
      return fs.readFileSync(localPath, 'utf8');
    }
    return fs.readFileSync(path.resolve(__dirname, '../../src/db', filename), 'utf8');
  }

  async init(): Promise<void> {
    if (this.engine === 'postgres') {
      this.pgPool = new Pool({ connectionString: config.databaseUrl });
      const schemaSql = this.readSchemaFile('schema.sql');
      await this.pgPool.query(schemaSql);
      await this.pgPool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS availability_hours TEXT NOT NULL DEFAULT ''");
      await this.pgPool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS accepts_audio INTEGER NOT NULL DEFAULT 1");
      await this.pgPool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS accepts_video INTEGER NOT NULL DEFAULT 1");
      await this.pgPool.query("ALTER TABLE user_favorites ADD COLUMN IF NOT EXISTS note TEXT NOT NULL DEFAULT ''");
      await this.pgPool.query('ALTER TABLE coin_packs ADD COLUMN IF NOT EXISTS original_price_inr_paise INTEGER NOT NULL DEFAULT 0');
      await this.pgPool.query('ALTER TABLE calls DROP CONSTRAINT IF EXISTS calls_status_check');
      await this.pgPool.query(
        "ALTER TABLE calls ADD CONSTRAINT calls_status_check CHECK (status IN ('RINGING', 'ACTIVE', 'ENDED', 'KILLED', 'MISSED'))"
      );
      const staleCutoff = new Date(Date.now() - 60_000).toISOString();
      const nowIso = new Date().toISOString();
      await this.pgPool.query(
        "UPDATE calls SET status = 'MISSED', ended_at = COALESCE(ended_at, $1), end_reason = COALESCE(end_reason, 'MISSED') WHERE status = 'RINGING' AND started_at < $2",
        [nowIso, staleCutoff]
      );
      await this.pgPool.query(
        "UPDATE users SET is_busy = 0 WHERE is_busy = 1 AND id NOT IN (SELECT caller_id FROM calls WHERE status IN ('RINGING', 'ACTIVE') UNION SELECT callee_id FROM calls WHERE status IN ('RINGING', 'ACTIVE'))"
      );
      await this.pgPool.query(
        `CREATE TABLE IF NOT EXISTS spark_reactions (
          spark_id TEXT NOT NULL REFERENCES host_sparks(id) ON DELETE CASCADE,
          reactor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          emoji TEXT NOT NULL,
          reacted_at TEXT NOT NULL,
          PRIMARY KEY (spark_id, reactor_id)
        )`
      );
      await this.pgPool.query('ALTER TABLE host_sparks DROP CONSTRAINT IF EXISTS host_sparks_media_type_check');
      await this.pgPool.query(
        "ALTER TABLE host_sparks ADD CONSTRAINT host_sparks_media_type_check CHECK (media_type IN ('TEXT', 'AUDIO', 'IMAGE', 'VIDEO'))"
      );
      this.runner = new PostgresRunner(this.pgPool);
      return;
    }

    const dbPath = this.customSqlitePath ?? config.sqlitePath;
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.sqliteDb = new DatabaseSync(dbPath);
    const schemaSql = this.readSchemaFile('sqlite-schema.sql');
    this.sqliteDb.exec(schemaSql);
    const callsTable = this.sqliteDb
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'calls'")
      .get() as { sql?: string } | undefined;
    if (callsTable?.sql && !callsTable.sql.includes("'MISSED'")) {
      const upgradedSql = callsTable.sql
        .replace(/CREATE TABLE(?:\s+IF NOT EXISTS)?\s+calls\b/i, 'CREATE TABLE calls_migrated')
        .replace("'KILLED')", "'KILLED', 'MISSED')");
      this.sqliteDb.exec('BEGIN IMMEDIATE');
      try {
        this.sqliteDb.exec(upgradedSql);
        this.sqliteDb.exec('INSERT INTO calls_migrated SELECT * FROM calls');
        this.sqliteDb.exec('DROP TABLE calls');
        this.sqliteDb.exec('ALTER TABLE calls_migrated RENAME TO calls');
        this.sqliteDb.exec('COMMIT');
      } catch (err) {
        this.sqliteDb.exec('ROLLBACK');
        throw err;
      }
    }
    const cols = this.sqliteDb.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === 'availability_hours')) {
      this.sqliteDb.exec("ALTER TABLE users ADD COLUMN availability_hours TEXT NOT NULL DEFAULT ''");
    }
    if (!cols.some((c) => c.name === 'accepts_audio')) {
      this.sqliteDb.exec('ALTER TABLE users ADD COLUMN accepts_audio INTEGER NOT NULL DEFAULT 1');
    }
    if (!cols.some((c) => c.name === 'accepts_video')) {
      this.sqliteDb.exec('ALTER TABLE users ADD COLUMN accepts_video INTEGER NOT NULL DEFAULT 1');
    }
    const favCols = this.sqliteDb.prepare('PRAGMA table_info(user_favorites)').all() as Array<{ name: string }>;
    if (!favCols.some((c) => c.name === 'note')) {
      this.sqliteDb.exec("ALTER TABLE user_favorites ADD COLUMN note TEXT NOT NULL DEFAULT ''");
    }
    const packCols = this.sqliteDb.prepare('PRAGMA table_info(coin_packs)').all() as Array<{ name: string }>;
    if (!packCols.some((c) => c.name === 'original_price_inr_paise')) {
      this.sqliteDb.exec('ALTER TABLE coin_packs ADD COLUMN original_price_inr_paise INTEGER NOT NULL DEFAULT 0');
    }
    const staleCutoff = new Date(Date.now() - 60_000).toISOString();
    const nowIso = new Date().toISOString();
    this.sqliteDb
      .prepare(
        "UPDATE calls SET status = 'MISSED', ended_at = COALESCE(ended_at, ?), end_reason = COALESCE(end_reason, 'MISSED') WHERE status = 'RINGING' AND started_at < ?"
      )
      .run(nowIso, staleCutoff);
    this.sqliteDb
      .prepare(
        "UPDATE users SET is_busy = 0 WHERE is_busy = 1 AND id NOT IN (SELECT caller_id FROM calls WHERE status IN ('RINGING', 'ACTIVE') UNION SELECT callee_id FROM calls WHERE status IN ('RINGING', 'ACTIVE'))"
      )
      .run();
    this.sqliteDb.exec(
      `CREATE TABLE IF NOT EXISTS spark_reactions (
        spark_id TEXT NOT NULL REFERENCES host_sparks(id) ON DELETE CASCADE,
        reactor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        emoji TEXT NOT NULL,
        reacted_at TEXT NOT NULL,
        PRIMARY KEY (spark_id, reactor_id)
      )`
    );
    const sparksTable = this.sqliteDb
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'host_sparks'")
      .get() as { sql?: string } | undefined;
    if (sparksTable?.sql && !sparksTable.sql.includes("'VIDEO'")) {
      const upgradedSparksSql = sparksTable.sql
        .replace(/CREATE TABLE(?:\s+IF NOT EXISTS)?\s+host_sparks\b/i, 'CREATE TABLE host_sparks_migrated')
        .replace("'IMAGE')", "'IMAGE', 'VIDEO')");
      this.sqliteDb.exec('BEGIN IMMEDIATE');
      try {
        this.sqliteDb.exec(upgradedSparksSql);
        this.sqliteDb.exec('INSERT INTO host_sparks_migrated SELECT * FROM host_sparks');
        this.sqliteDb.exec('DROP TABLE host_sparks');
        this.sqliteDb.exec('ALTER TABLE host_sparks_migrated RENAME TO host_sparks');
        this.sqliteDb.exec('COMMIT');
      } catch (err) {
        this.sqliteDb.exec('ROLLBACK');
        throw err;
      }
    }
    this.runner = new SqliteRunner(this.sqliteDb);
  }

  query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.runner.query<T>(sql, params);
  }

  queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    return this.runner.queryOne<T>(sql, params);
  }

  execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    return this.runner.execute(sql, params);
  }

  async withTransaction<T>(fn: (tx: DbRunner) => Promise<T>): Promise<T> {
    if (this.pgPool) {
      const client = await this.pgPool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(new PostgresRunner(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    if (!this.sqliteDb) {
      throw new Error('Database not initialized');
    }
    this.sqliteDb.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn(new SqliteRunner(this.sqliteDb));
      this.sqliteDb.exec('COMMIT');
      return result;
    } catch (err) {
      this.sqliteDb.exec('ROLLBACK');
      throw err;
    }
  }

  async close(): Promise<void> {
    if (this.pgPool) {
      await this.pgPool.end();
    }
    if (this.sqliteDb) {
      this.sqliteDb.close();
    }
  }
}

export const db = new AppDatabase();
