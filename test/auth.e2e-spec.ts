import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DbService } from '../src/db/db.service';
import { createE2eApp, type E2eApp } from './create-e2e-app';

describe('Auth routes (e2e)', () => {
  let app: E2eApp;
  let userRegistered = false;

  const uniqueId = randomUUID().replaceAll('-', '');
  const credentials = {
    email: `auth-e2e-${uniqueId}@example.com`,
    username: `auth_e2e_${uniqueId}`,
    password: '12345678',
  };

  beforeAll(async () => {
    app = await createE2eApp();
  });

  afterAll(async () => {
    if (!app) return;

    try {
      if (userRegistered) {
        const db = app.get(DbService);
        await db.user.deleteMany({
          where: { email: credentials.email },
        });
      }
    } finally {
      await app.close();
    }
  });

  it('registers a user and sets auth cookies', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send(credentials)
      .expect(204);
    userRegistered = true;

    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringContaining('accessToken='),
        expect.stringContaining('refreshToken='),
      ]),
    );
  });

  it('logs in a registered user and sets auth cookies', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: credentials.email,
        password: credentials.password,
      })
      .expect(204);

    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringContaining('accessToken='),
        expect.stringContaining('refreshToken='),
      ]),
    );
  });

  it('rejects invalid login credentials', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: credentials.email,
        password: 'wrong-password',
      })
      .expect(401)
      .expect({
        statusCode: 401,
        message: 'Invalid login or password',
        error: 'Unauthorized',
      });
  });
});
