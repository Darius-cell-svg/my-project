require('./setup');
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/prisma');

let ownerToken;
let otherToken;
let ownerId;
let otherId;

beforeEach(async () => {
  await prisma.task.deleteMany();
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();

  const owner = await request(app).post('/api/auth/register').send({
    email: 'owner@test.com',
    password: 'password123',
    name: 'Owner',
  });
  ownerToken = owner.body.data.accessToken;
  ownerId = owner.body.data.user.id;

  const other = await request(app).post('/api/auth/register').send({
    email: 'other@test.com',
    password: 'password123',
    name: 'Other',
  });
  otherToken = other.body.data.accessToken;
  otherId = other.body.data.user.id;
});

describe('Projects — CRUD с аутентификацией', () => {
  test('POST /api/projects — 401 без токена', async () => {
    const res = await request(app).post('/api/projects').send({ title: 'X' });
    expect(res.status).toBe(401);
  });

  test('POST /api/projects — 201 создаёт проект у текущего пользователя', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'My Project', description: 'desc' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      title: 'My Project',
      ownerId: ownerId,
    });
  });

  test('POST /api/projects — 422 при пустом title', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: '' });

    expect(res.status).toBe(422);
    expect(res.body.error.status).toBe(422);
  });

  test('GET /api/projects — пагинация и meta', async () => {
    for (let i = 1; i <= 3; i += 1) {
      await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: `Project ${i}` });
    }

    const res = await request(app)
      .get('/api/projects?page=1&limit=2')
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta).toMatchObject({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
    });
  });

  test('GET /api/projects — USER видит только свои проекты', async () => {
    await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Owner project' });
    await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ title: 'Other project' });

    const res = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${otherToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].title).toBe('Other project');
  });
});

describe('Projects — проверка владельца', () => {
  test('PATCH /api/projects/:id — 403 для чужого проекта', async () => {
    const created = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Owner project' });

    const res = await request(app)
      .patch(`/api/projects/${created.body.data.id}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ title: 'Hacked' });

    expect(res.status).toBe(403);
  });

  test('PATCH /api/projects/:id — 200 для владельца', async () => {
    const created = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Owner project' });

    const res = await request(app)
      .patch(`/api/projects/${created.body.data.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Updated' });

    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe('Updated');
  });

  test('DELETE /api/projects/:id — 204 для владельца', async () => {
    const created = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'To delete' });

    const res = await request(app)
      .delete(`/api/projects/${created.body.data.id}`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(204);
  });

  test('DELETE /api/projects/:id — 403 для чужого', async () => {
    const created = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Owner project' });

    const res = await request(app)
      .delete(`/api/projects/${created.body.data.id}`)
      .set('Authorization', `Bearer ${otherToken}`);

    expect(res.status).toBe(403);
  });
});