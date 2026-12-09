import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '../../..');
export const CLIENT_DIR = path.join(PROJECT_ROOT, 'client');
export const CLIENT_DIST_DIR = path.join(CLIENT_DIR, 'dist');
export const CLIENT_INDEX_HTML = path.join(CLIENT_DIST_DIR, 'index.html');
export const STORAGE_UPLOADS_DIR = path.join(PROJECT_ROOT, 'storage', 'uploads');
