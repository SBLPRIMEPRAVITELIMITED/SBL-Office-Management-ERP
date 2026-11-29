import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

function deriveAesKey() {
  return crypto.createHash('sha256').update(String(env.encryptionKey)).digest();
}

export function encryptJson(obj) {
  if (!obj) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveAesKey(), iv);
  const plaintext = typeof obj === 'string' ? obj : JSON.stringify(obj);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64');
}

export function decryptJson(payload, parseJson = true) {
  if (!payload) return parseJson ? {} : null;
  const raw = Buffer.from(payload, 'base64');
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const ciphertext = raw.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', deriveAesKey(), iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return parseJson ? JSON.parse(decrypted) : decrypted;
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export function signJwt(payload) {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: '365d' });
}

export function verifyJwt(token) {
  return jwt.verify(token, env.jwtSecret);
}

export function nowSql(date = new Date()) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export function addMinutesSql(minutes, baseDate = new Date()) {
  return nowSql(new Date(baseDate.getTime() + minutes * 60_000));
}

export function addHoursSql(hours, baseDate = new Date()) {
  return nowSql(new Date(baseDate.getTime() + hours * 3_600_000));
}

export function addDaysSql(days, baseDate = new Date()) {
  return nowSql(new Date(baseDate.getTime() + days * 86_400_000));
}
