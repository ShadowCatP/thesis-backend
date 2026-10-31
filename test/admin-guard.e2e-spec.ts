import request from 'supertest';
import { DbService } from '../src/db/db.service';
import {
  createE2eApp,
  createE2eUser,
  type E2eApp,
  type E2eUser,
} from './create-e2e-app';

type TestUser = {
  id: string;
  email: string;
  username: string;
  password: string;
  streamId: string;
};

describe('Admin routes (e2e)', () => {
  let app: E2eApp;
  let db: DbService;
  let normalUser: E2eUser;
  let adminUser: E2eUser;
  let bulkAdmin: E2eUser;
  let bulkUserIds: string[] = [];

  beforeAll(async () => {
    app = await createE2eApp();
    db = app.get(DbService);
    normalUser = await createE2eUser(app);
    adminUser = await createE2eUser(app);
    bulkAdmin = await createE2eUser(app);

    await db.user.update({
      where: { id: adminUser.id },
      data: { isAdmin: true },
    });
    await db.user.update({
      where: { id: bulkAdmin.id },
      data: { isAdmin: true },
    });
  });

  afterAll(async () => {
    if (!app) return;

    try {
      await db.user.deleteMany({
        where: {
          id: {
            in: [
              normalUser?.id,
              adminUser?.id,
              bulkAdmin?.id,
              ...bulkUserIds,
            ].filter((id): id is string => Boolean(id)),
          },
        },
      });
    } finally {
      await app.close();
    }
  });

  it('rejects anonymous callers with 401', async () => {
    await request(app.getHttpServer()).get('/api/admin/users').expect(401);
  });

  it('rejects normal users with 403', async () => {
    await request(app.getHttpServer())
      .get('/api/admin/users')
      .set('Cookie', normalUser.cookies)
      .expect(403);
  });

  it('allows admins with 200', async () => {
    await request(app.getHttpServer())
      .get('/api/admin/users')
      .set('Cookie', adminUser.cookies)
      .expect(200);
  });

  it('checks isAdmin from DB on every request', async () => {
    await db.user.update({
      where: { id: adminUser.id },
      data: { isAdmin: false },
    });

    try {
      await request(app.getHttpServer())
        .get('/api/admin/users')
        .set('Cookie', adminUser.cookies)
        .expect(403);
    } finally {
      await db.user.update({
        where: { id: adminUser.id },
        data: { isAdmin: true },
      });
    }
  });

  it('creates test users with streams and usable returned passwords', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/admin/users/bulk')
      .set('Cookie', bulkAdmin.cookies)
      .send({ count: 2 })
      .expect(201);
    const testUsers = response.body as TestUser[];
    bulkUserIds = testUsers.map((testUser) => testUser.id);

    expect(testUsers).toHaveLength(2);

    for (const testUser of testUsers) {
      const stream = await db.stream.findUnique({
        where: { id: testUser.streamId },
      });
      expect(stream?.userId).toBe(testUser.id);
      expect(stream).not.toBeNull();

      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        })
        .expect(204);
    }
  });

  it('deletes test users but refuses non-test users', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/admin/users/bulk')
      .set('Cookie', bulkAdmin.cookies)
      .send({ count: 1 })
      .expect(201);
    const [testUser] = response.body as TestUser[];
    bulkUserIds.push(testUser.id);

    const deletion = await request(app.getHttpServer())
      .delete('/api/admin/users')
      .set('Cookie', bulkAdmin.cookies)
      .send({ ids: [testUser.id, normalUser.id] })
      .expect(200);

    expect(deletion.body).toEqual({ count: 1 });
    await expect(
      db.user.findUnique({ where: { id: testUser.id } }),
    ).resolves.toBeNull();
    await expect(
      db.user.findUnique({ where: { id: normalUser.id } }),
    ).resolves.toEqual(expect.objectContaining({ id: normalUser.id }));
  });
});
