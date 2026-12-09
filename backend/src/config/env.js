import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT } from './paths.js';

for (const envPath of [
  path.join(PROJECT_ROOT, '.env'),
  path.resolve(PROJECT_ROOT, '../.env'),
  path.resolve(PROJECT_ROOT, '../../.env'),
]) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}
dotenv.config();

function parseDatabaseUrl(rawUrl) {
  if (!rawUrl) return {};
  try {
    const u = new URL(rawUrl);
    return {
      host: u.hostname || undefined,
      port: u.port ? Number(u.port) : undefined,
      database: u.pathname ? u.pathname.replace(/^\/+/, '') : undefined,
      user: u.username ? decodeURIComponent(u.username) : undefined,
      password: u.password ? decodeURIComponent(u.password) : undefined,
    };
  } catch {
    return {};
  }
}

const urlDb = parseDatabaseUrl(process.env.DATABASE_URL || process.env.MYSQL_URL);
const dbUser = process.env.DB_USERNAME || process.env.DB_USER || process.env.MYSQL_USER || urlDb.user || 'root';
const dbPassword =
  process.env.DB_PASSWORD ||
  process.env.DB_PASS ||
  process.env.MYSQL_PASSWORD ||
  urlDb.password ||
  '';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  appName: process.env.APP_NAME && !/zippy/i.test(process.env.APP_NAME)
    ? process.env.APP_NAME
    : 'SBL Office Management Software',
  appUrl: process.env.APP_URL || 'https://evident-yellowgreen-echidna-62.hostingersite.com',
  jwtSecret: process.env.JWT_SECRET || process.env.APP_KEY || 'zippy-dev-jwt-secret-change-in-production',
  encryptionKey: process.env.APP_ENCRYPTION_KEY || process.env.APP_KEY || 'zippy-dev-encryption-key-32-chars',
  db: {
    connection: process.env.DB_CONNECTION || (process.env.NODE_ENV === 'test' ? 'sqlite' : 'mysql'),
    host: process.env.DB_HOST || process.env.MYSQL_HOST || urlDb.host || '127.0.0.1',
    port: Number(process.env.DB_PORT || process.env.MYSQL_PORT || urlDb.port || 3306),
    database:
      process.env.DB_DATABASE ||
      process.env.DB_NAME ||
      process.env.MYSQL_DATABASE ||
      urlDb.database ||
      'zippy_automation',
    user: dbUser,
    password: dbPassword,
    isDefaultRootWithoutPassword: dbUser === 'root' && !dbPassword,
  },
  meta: {
    appId: process.env.META_APP_ID || '',
    appSecret: process.env.META_APP_SECRET || '',
    verifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN || '',
  },
  whatsapp: {
    appSecret: process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET || '',
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || process.env.META_WEBHOOK_VERIFY_TOKEN || '',
  },
  googleAds: {
    clientId: process.env.GOOGLE_ADS_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_ADS_CLIENT_SECRET || '',
    developerToken: process.env.GOOGLE_ADS_DEVELOPER_TOKEN || '',
  },
  zippyPublicApiKey: process.env.ZIPPY_PUBLIC_API_KEY || '',
  dsaAppUrl: (process.env.DSA_APP_URL || 'https://reasoned-peachpuff-dog-80.hostingersite.com').replace(/\/+$/, ''),
  dsaSyncKey: process.env.DSA_SYNC_KEY || process.env.ZIPPY_SYNC_KEY || (process.env.NODE_ENV === 'test' ? process.env.APP_ENCRYPTION_KEY : '') || 'zippy-dsa-sync-secret-2026',
};
