import 'dotenv/config';
import { execSync } from 'child_process';
import path from 'path';

export default async function globalSetup() {
  const root = path.resolve(__dirname, '..');
  const base = process.env.DATABASE_URL ?? '';
  const testUrl =
    process.env.TEST_DATABASE_URL ??
    base.replace(/\/[^/?]+(\?.*)?$/, '/messaging_platform_test$1');
  execSync('npx prisma db push', {
    cwd: root,
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: 'inherit',
  });
}
