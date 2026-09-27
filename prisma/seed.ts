import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { StorageModule } from '../src/storage/storage.module';
import { NestFactory } from '@nestjs/core/nest-factory';
import { StorageService } from '../src/storage/storage.service';
import { join } from 'path';
import { readFileSync } from 'fs';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), StorageModule],
})
class SeedModule {}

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

const IMAGE_EXT = 'jpg';
const IMAGE_CONTENT_TYPE = 'image/jpeg';

async function main() {
  const appContext = await NestFactory.createApplicationContext(SeedModule, {
    logger: false,
  });
  const storageService = appContext.get(StorageService);

  for (const category of CATEGORIES) {
    const imagePath = join(
      __dirname,
      'seed-assets',
      'categories',
      `${category.slug}.${IMAGE_EXT}`,
    );

    let imageUrl: string | undefined;
    try {
      const imageBuffer = readFileSync(imagePath);
      const key = await storageService.uploadCategoryImage(
        category.slug,
        imageBuffer,
        IMAGE_CONTENT_TYPE,
        IMAGE_EXT,
      );
      imageUrl = storageService.getCategoryImageUrl(key);
    } catch {
      console.warn(
        `No image found for "${category.slug}" — skipping image upload`,
      );
    }

    await db.streamCategory.upsert({
      where: { slug: category.slug },
      update: { name: category.name, ...(imageUrl ? { imageUrl } : {}) },
      create: { slug: category.slug, name: category.name, imageUrl },
    });
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
