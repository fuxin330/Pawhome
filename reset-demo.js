import { rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDb, seedDatabase } from './db.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || join(ROOT, 'data', 'app.db');
for (const suffix of ['', '-wal', '-shm']) {
  try { rmSync(dbPath + suffix, { force: true }); } catch { /* ignore */ }
}
const db = createDb(dbPath);
seedDatabase(db);
db.close();
console.log('演示数据已重置：' + dbPath);
console.log('演示账号：admin / Admin@123，rescue / Rescue@123，adopter / Adopter@123');
