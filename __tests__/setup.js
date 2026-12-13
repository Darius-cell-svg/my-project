process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_do_not_use_in_prod';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_do_not_use_in_prod';
process.env.JWT_ACCESS_TTL = '15m';
process.env.JWT_REFRESH_TTL = '7d';

if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

const prisma = require('../src/prisma');

afterAll(async () => {
  await prisma.$disconnect();
});

// Глобальный таймаут (Jest уже настроен в package.json, но на всякий случай)
jest.setTimeout(20000);