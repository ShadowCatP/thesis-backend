import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DbService } from '../src/db/db.service';
import { StorageService } from '../src/storage/storage.service';

export type E2eApp = INestApplication<App>;

export type E2eUser = {
  id: string;
  email: string;
  username: string;
  password: string;
  cookies: string[];
};

export async function createE2eApp(): Promise<E2eApp> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(StorageService)
    .useValue({})
    .compile();

  const app = moduleFixture.createNestApplication();
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );
  await app.init();

  return app;
}

export async function createE2eUser(app: E2eApp): Promise<E2eUser> {
  const uniqueId = randomUUID().replaceAll('-', '');
  const credentials = {
    email: `e2e-${uniqueId}@example.com`,
    username: `e2e_${uniqueId}`,
    password: 'test-password',
  };

  const response = await request(app.getHttpServer())
    .post('/api/auth/register')
    .send(credentials)
    .expect(204);
  const cookies = response.headers['set-cookie'];

  if (!cookies) {
    throw new Error('Registration did not set auth cookies');
  }
  const authCookies = Array.isArray(cookies) ? cookies : [cookies];

  const user = await app
    .get(DbService)
    .user.findUniqueOrThrow({ where: { email: credentials.email } });

  return { ...credentials, id: user.id, cookies: authCookies };
}
