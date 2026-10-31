import { DbService } from '../src/db/db.service';
import request from 'supertest';
import {
  createE2eApp,
  createE2eUser,
  type E2eApp,
  type E2eUser,
} from './create-e2e-app';

describe('Stream key rotation', () => {
  let app: E2eApp;
  let db: DbService;
  let user: E2eUser;
  let streamId: string;

  beforeAll(async () => {
    app = await createE2eApp();
    user = await createE2eUser(app);
    db = app.get(DbService);

    const stream = await db.stream.create({
      data: {
        userId: user.id,
        streamKey: `stream-key-${user.id}`,
      },
    });
    streamId = stream.id;
  });

  afterAll(async () => {
    if (!app) return;

    try {
      if (user?.id) {
        await db.user.delete({ where: { id: user.id } });
      }
    } finally {
      await app.close();
    }
  });

  it('rotates stream key and invalidates old key', async () => {
    const oldStream = await db.stream.findUniqueOrThrow({
      where: { id: streamId },
    });

    await request(app.getHttpServer())
      .post('/api/streams/validate-key')
      .send({
        action: 'publish',
        path: oldStream.id,
        token: oldStream.streamKey,
      })
      .expect(204);

    const response = await request(app.getHttpServer())
      .post('/api/streams/key/rotate')
      .set('Cookie', user.cookies)
      .expect(201);
    const rotatedStream = response.body as {
      id: string;
      userId: string;
      streamKey: string;
    };
    expect(rotatedStream.id).toBe(oldStream.id);
    expect(rotatedStream.userId).toBe(user.id);
    expect(typeof rotatedStream.streamKey).toBe('string');
    expect(rotatedStream.streamKey).not.toBe(oldStream.streamKey);

    await request(app.getHttpServer())
      .post('/api/streams/validate-key')
      .send({
        action: 'publish',
        path: oldStream.id,
        token: oldStream.streamKey,
      })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/streams/validate-key')
      .send({
        action: 'publish',
        path: rotatedStream.id,
        token: rotatedStream.streamKey,
      })
      .expect(204);
  });

  it('rejects unauthenticated rotation', async () => {
    await request(app.getHttpServer())
      .post('/api/streams/key/rotate')
      .expect(401);
  });

  it('rejects rotation for banned stream without changing key', async () => {
    const stream = await db.stream.update({
      where: { id: streamId },
      data: { isBanned: true },
    });

    try {
      await request(app.getHttpServer())
        .post('/api/streams/key/rotate')
        .set('Cookie', user.cookies)
        .expect(403);

      const unchangedStream = await db.stream.findUniqueOrThrow({
        where: { id: streamId },
      });
      expect(unchangedStream.streamKey).toBe(stream.streamKey);
    } finally {
      await db.stream.update({
        where: { id: streamId },
        data: { isBanned: false },
      });
    }
  });

  it('creates stream when user has no stream', async () => {
    const newUser = await createE2eUser(app);

    try {
      const response = await request(app.getHttpServer())
        .post('/api/streams/key/rotate')
        .set('Cookie', newUser.cookies)
        .expect(201);
      const newStream = response.body as {
        userId: string;
        streamKey: string;
      };

      expect(newStream.userId).toBe(newUser.id);
      expect(typeof newStream.streamKey).toBe('string');
    } finally {
      await db.user.delete({ where: { id: newUser.id } });
    }
  });

  it('invalidates each previous key after repeated rotation', async () => {
    const initialStream = await db.stream.findUniqueOrThrow({
      where: { id: streamId },
    });
    const firstResponse = await request(app.getHttpServer())
      .post('/api/streams/key/rotate')
      .set('Cookie', user.cookies)
      .expect(201);
    const firstStream = firstResponse.body as {
      id: string;
      streamKey: string;
    };
    const secondResponse = await request(app.getHttpServer())
      .post('/api/streams/key/rotate')
      .set('Cookie', user.cookies)
      .expect(201);
    const secondStream = secondResponse.body as {
      id: string;
      streamKey: string;
    };

    expect(firstStream.streamKey).not.toBe(initialStream.streamKey);
    expect(secondStream.streamKey).not.toBe(firstStream.streamKey);

    await request(app.getHttpServer())
      .post('/api/streams/validate-key')
      .send({
        action: 'publish',
        path: streamId,
        token: firstStream.streamKey,
      })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/streams/validate-key')
      .send({
        action: 'publish',
        path: streamId,
        token: secondStream.streamKey,
      })
      .expect(204);
  });
});
