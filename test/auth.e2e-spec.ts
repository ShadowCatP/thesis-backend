import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DbService } from '../src/db/db.service';
import { StorageService } from '../src/storage/storage.service';

describe('Auth routes (e2e)', () => {
  let app: INestApplication<App>;
  let userRegistered = false;

  const uniqueId = randomUUID().replaceAll('-', '');
  const credentials = {
    email: `auth-e2e-${uniqueId}@example.com`,
    username: `auth_e2e_${uniqueId}`,
    password: '12345678',
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(StorageService)
      .useValue({})
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    await app.init();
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
