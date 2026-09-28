import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';

import {
  CreateBucketCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { createHash } from 'crypto';

const CATEGORIES_BUCKET_NAME = 'categories';

const CATEGORIES = [
  { slug: 'just-chatting', name: 'Just Chatting' },
  { slug: 'music', name: 'Music' },
  { slug: 'software-dev', name: 'Software Development' },
  { slug: 'art', name: 'Art' },
  { slug: 'irl', name: 'IRL' },
];

const IMAGE_EXT = 'jpg';
const IMAGE_CONTENT_TYPE = 'image/jpeg';

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

const adapter = new PrismaPg(pool);
const db = new PrismaClient({ adapter });

const s3 = new S3Client({
  endpoint: process.env.MINIO_ENDPOINT!,
  region: 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.MINIO_ROOT_USER!,
    secretAccessKey: process.env.MINIO_ROOT_PASSWORD!,
  },
});

async function ensureBucketExists(bucketName: string) {
  try {
    await s3.send(
      new HeadBucketCommand({
        Bucket: bucketName,
      }),
    );

    console.log(`Bucket "${bucketName}" already exists`);
    return;
  } catch {
    console.log(`Bucket "${bucketName}" does not exist, creating...`);
  }

  await s3.send(
    new CreateBucketCommand({
      Bucket: bucketName,
    }),
  );

  await s3.send(
    new PutBucketPolicyCommand({
      Bucket: bucketName,
      Policy: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: '*',
            Action: ['s3:GetObject'],
            Resource: [`arn:aws:s3:::${bucketName}/*`],
          },
        ],
      }),
    }),
  );

  console.log(`Created bucket "${bucketName}"`);
}

async function imageChanged(
  bucket: string,
  key: string,
  imageBuffer: Buffer,
): Promise<boolean> {
  try {
    const existing = await s3.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );

    const localHash = createHash('md5').update(imageBuffer).digest('hex');

    const remoteHash = existing.ETag?.replace(/"/g, '');

    return localHash !== remoteHash;
  } catch (error) {
    if (typeof error === 'object' && error !== null) {
      const awsError = error as {
        name?: string;
        $metadata?: { httpStatusCode?: number };
      };

      if (
        awsError.name === 'NotFound' ||
        awsError.$metadata?.httpStatusCode === 404
      ) {
        return true;
      }
    }

    if (error instanceof Error) {
      throw error;
    }

    throw new Error('Failed to inspect remote image', { cause: error });
  }
}

async function main() {
  console.log('Starting seed...');

  await ensureBucketExists(CATEGORIES_BUCKET_NAME);

  const publicUrl = process.env.MINIO_PUBLIC_URL!;

  for (const category of CATEGORIES) {
    const imagePath = join(
      process.cwd(),
      'prisma',
      'seed-assets',
      'categories',
      `${category.slug}.${IMAGE_EXT}`,
    );

    let imageUrl: string | undefined;

    console.log(`Processing category: ${category.slug}`);

    if (!existsSync(imagePath)) {
      console.warn(`Image not found: ${imagePath}`);
    } else {
      const imageBuffer = readFileSync(imagePath);
      const key = `${category.slug}.${IMAGE_EXT}`;

      const changed = await imageChanged(
        CATEGORIES_BUCKET_NAME,
        key,
        imageBuffer,
      );

      if (changed) {
        console.log(`Uploading changed image: ${key}`);

        await s3.send(
          new PutObjectCommand({
            Bucket: CATEGORIES_BUCKET_NAME,
            Key: key,
            Body: imageBuffer,
            ContentType: IMAGE_CONTENT_TYPE,
          }),
        );

        console.log(`Uploaded: ${key}`);
      } else {
        console.log(`Image unchanged: ${key}`);
      }

      imageUrl = `${publicUrl}/${CATEGORIES_BUCKET_NAME}/${key}`;
    }

    await db.streamCategory.upsert({
      where: {
        slug: category.slug,
      },
      update: {
        name: category.name,
        ...(imageUrl ? { imageUrl } : {}),
      },
      create: {
        slug: category.slug,
        name: category.name,
        imageUrl,
      },
    });

    console.log(`Database updated: ${category.slug}`);
  }

  console.log('Seed completed successfully');
}

main()
  .catch((error) => {
    console.error('Seed failed:');
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
    await pool.end();
  });
