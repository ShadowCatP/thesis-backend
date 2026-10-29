import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DbService } from '../src/db/db.service';
import { createE2eApp, type E2eApp } from './create-e2e-app';

describe('Stream publishing route', () => {
  let app: E2eApp;
  let db: DbService;
  let userId: string;

  const uniqueId = randomUUID();
  const streamKey = `stream-key-${uniqueId}`;

  beforeAll(async () => {
    app = await createE2eApp();

    db = app.get(DbService);
    const user = await db.user.create({
      data: {
        email: `stream-publish-e2e-${uniqueId}@example.com`,
        username: `stream_publish_e2e_${uniqueId}`,
        password: 'test-password',
        stream: { create: { streamKey } },
      },
    });
    userId = user.id;
  });

  afterAll(async () => {
    if (!app) return;

    try {
      if (userId) {
        await db.user.delete({ where: { id: userId } });
      }
    } finally {
      await app.close();
    }
  });

  it('validates a stream publish request with the correct path and stream key', async () => {
    const stream = await db.stream.findUniqueOrThrow({ where: { userId } });

    await request(app.getHttpServer())
      .post('/api/streams/validate-key')
      .send({
        action: 'publish',
        path: stream.id,
        token: stream.streamKey,
      })
      .expect(204);
  });

  it.each([
    ['read', 403],
    ['playback', 403],
    ['api', 403],
    ['metrics', 403],
    ['pprof', 403],
    ['Publish', 403],
    ['invalid-action', 403],
    ['', 403],
    [null, 400],
    [123, 400],
  ])('rejects action %p', async (action, expectedStatus) => {
    const stream = await db.stream.findUniqueOrThrow({ where: { userId } });

    await request(app.getHttpServer())
      .post('/api/streams/validate-key')
      .send({ action, path: stream.id, token: stream.streamKey })
      .expect(expectedStatus);
  });

  it('should not allow publish with wrong stream key', async () => {
    const stream = await db.stream.findFirstOrThrow({ where: { userId } });

    await request(app.getHttpServer())
      .post('/api/streams/validate-key')
      .send({ action: 'publish', path: stream.id, token: 'invalid' })
      .expect(401);
  });

  it('should now allow publish for not owned stream', async () => {
    const stream = await db.stream.findFirstOrThrow({ where: { userId } });

    await request(app.getHttpServer())
      .post('/api/streams/validate-key')
      .send({ action: 'publish', path: 'invalid', token: stream.streamKey })
      .expect(401);
  });

  it.each(['action', 'path', 'token'])(
    'rejects request missing %s',
    async (missingField) => {
      const stream = await db.stream.findFirstOrThrow({ where: { userId } });
      const payload = {
        action: 'publish',
        path: stream.id,
        token: stream.streamKey,
      };
      delete payload[missingField];

      await request(app.getHttpServer())
        .post('/api/streams/validate-key')
        .send(payload)
        .expect(400);
    },
  );
});
