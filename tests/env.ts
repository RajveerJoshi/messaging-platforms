import 'dotenv/config';

const base = process.env.DATABASE_URL ?? '';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  base.replace(/\/[^/?]+(\?.*)?$/, '/messaging_platform_test$1');
process.env.NODE_ENV = 'test';
