import mysql from 'mysql2/promise';
import { env } from '../config/env.js';

let pool = null;
let sqliteDb = null;

function createRunner(conn, isSqlite) {
  const normalizeParam = (val) => {
    if (val === undefined) return null;
    if (typeof val === 'boolean') return val ? 1 : 0;
    if (val instanceof Date) return val.toISOString().slice(0, 19).replace('T', ' ');
    return val;
  };

  return {
    dialect: isSqlite ? 'sqlite' : 'mysql',
    async query(sql, params = []) {
      const bound = params.map(normalizeParam);
      if (isSqlite) {
        return conn.prepare(sql).all(...bound);
      }
      const [rows] = await conn.execute(sql, bound);
      return rows;
    },
    async queryOne(sql, params = []) {
      const rows = await this.query(sql, params);
      return rows[0] || null;
    },
    async execute(sql, params = []) {
      const bound = params.map(normalizeParam);
      if (isSqlite) {
        const res = conn.prepare(sql).run(...bound);
        return { insertId: Number(res.lastInsertRowid || 0), affectedRows: Number(res.changes || 0) };
      }
      const [res] = await conn.execute(sql, bound);
      return { insertId: Number(res.insertId || 0), affectedRows: Number(res.affectedRows || 0) };
    },
    async execRaw(sql) {
      if (isSqlite) {
        conn.exec(sql);
        return;
      }
      await conn.query(sql);
    },
  };
}

export async function getDb() {
  if (env.db.connection === 'sqlite') {
    if (!sqliteDb) {
      const { DatabaseSync } = await import('node:sqlite');
      sqliteDb = new DatabaseSync(':memory:');
      sqliteDb.exec('PRAGMA foreign_keys = ON;');
      sqliteDb.exec('PRAGMA busy_timeout = 5000;');
      sqliteDb.exec('PRAGMA temp_store = MEMORY;');
      sqliteDb.exec('PRAGMA cache_size = -16000;');
    }
    return createRunner(sqliteDb, true);
  }

  if (!pool) {
    pool = mysql.createPool({
      host: env.db.host,
      port: env.db.port,
      database: env.db.database,
      user: env.db.user,
      password: env.db.password,
      waitForConnections: true,
      connectionLimit: 20,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      timezone: 'Z',
    });
  }
  return createRunner(pool, false);
}

export async function withTransaction(fn) {
  const db = await getDb();
  if (db.dialect === 'sqlite') {
    await db.execRaw('BEGIN');
    try {
      const result = await fn(db);
      await db.execRaw('COMMIT');
      return result;
    } catch (err) {
      await db.execRaw('ROLLBACK');
      throw err;
    }
  }

  const conn = await pool.getConnection();
  const tx = createRunner(conn, false);
  await conn.beginTransaction();
  try {
    const result = await fn(tx);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function resetTestDatabase() {
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
}

export async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
}
