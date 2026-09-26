import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const db = new PrismaClient({ adapter });

const CATEGORIES = [
  { slug: 'just-chatting', name: 'Just Chatting' },
  { slug: 'music', name: 'Music' },
  { slug: 'software-dev', name: 'Software Development' },
  { slug: 'art', name: 'Art' },
  { slug: 'irl', name: 'IRL' },
];

async function main() {
  for (const category of CATEGORIES) {
    await db.streamCategory.upsert({
      where: { slug: category.slug },
      update: { name: category.name },
      create: category,
    });
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
