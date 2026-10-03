// prisma/backfill-user-colors.ts
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { pickRandomUserColor } from '../src/common/constants';
import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is not set');

const pool = new pg.Pool({
  connectionString: databaseUrl,
});

const adapter = new PrismaPg(pool);
const db = new PrismaClient({ adapter });

async function main() {
  const users = await db.user.findMany({ select: { id: true } });

  for (const user of users) {
    await db.user.update({
      where: { id: user.id },
      data: { color: pickRandomUserColor() },
    });
  }

  console.log(`Assigned random colors to ${users.length} users`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
