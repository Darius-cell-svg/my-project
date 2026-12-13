require('./setup');
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/prisma');

const TEST_USER = {
  email: 'alice@test.com',
  password: 'password123',
  name: 'Alice',
};

beforeEach(async () => {
  await prisma.task.deleteMany();
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();
});

describe('Auth — регистрация', () => {
  test('POST /api/auth/register — 201, возвращает user + access + refresh', async () => {
    const res = await request(app).post('/api/auth/register').send(TEST_USER);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toMatchObject({
      email: TEST_USER.email,
      name: TEST_USER.name,
      role: 'USER',
    });
    expect(res.body.data.user).not.toHaveProperty('password');
    expect(typeof res.body.data.accessToken).toBe('string');
    expect(typeof res.body.data.refreshToken).toBe('string');
  });

  test('POST /api/auth/register — 422 при невалидном теле', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'not-an-email', password: 'short' });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.error.status).toBe(422);
    expect(Array.isArray(res.body.error.details)).toBe(true);
  });

  test('POST /api/auth/register — 409 при дубликате email', async () => {
    await request(app).post('/api/auth/register').send(TEST_USER);
    const res = await request(app).post('/api/auth/register').send(TEST_USER);

    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/already registered/i);
  });
});

describe('Auth — логин', () => {
  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(TEST_USER);
  });

  test('POST /api/auth/login — 200 с валидными данными', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: TEST_USER.email, password: TEST_USER.password });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.refreshToken).toBeDefined();
    expect(res.body.data.user.email).toBe(TEST_USER.email);
  });

  test('POST /api/auth/login — 401 при неверном пароле', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: TEST_USER.email, password: 'wrong-password' });

    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/invalid credentials/i);
  });
});

describe('Auth — refresh', () => {
  test('POST /api/auth/refresh — 200, выдаёт новый access', async () => {
    await request(app).post('/api/auth/register').send(TEST_USER);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: TEST_USER.email, password: TEST_USER.password });

    const res = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: login.body.data.refreshToken });

    expect(res.status).toBe(200);
    expect(typeof res.body.data.accessToken).toBe('string');
  });

  test('POST /api/auth/refresh — 401 при неизвестном токене', async () => {
    const res = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: 'a'.repeat(50) });

    expect(res.status).toBe(401);
  });
});