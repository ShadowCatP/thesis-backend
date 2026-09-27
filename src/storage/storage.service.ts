import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';

const AVATARS_BUCKET_NAME = 'avatars';
const CATEGORIES_BUCKET_NAME = 'categories';
const THUMBNAILS_BUCKET_NAME = 'thumbnails';
const PUBLIC_BUCKETS = [
  AVATARS_BUCKET_NAME,
  CATEGORIES_BUCKET_NAME,
  THUMBNAILS_BUCKET_NAME,
];

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;

  constructor(private configService: ConfigService) {
    this.client = new S3Client({
      endpoint: this.configService.getOrThrow<string>('MINIO_ENDPOINT'),
      region: 'us-east-1',
      forcePathStyle: true,
      credentials: {
        accessKeyId: this.configService.getOrThrow<string>('MINIO_ROOT_USER'),
        secretAccessKey: this.configService.getOrThrow<string>(
          'MINIO_ROOT_PASSWORD',
        ),
      },
    });
  }
  async onModuleInit() {
    for (const bucket of PUBLIC_BUCKETS) {
      await this.ensureBucketExists(bucket);
    }
  }

  async uploadAvatar(userId: string, file: Express.Multer.File) {
    const ext = file.originalname.split('.').pop();
    const key = `${userId}/${randomUUID()}.${ext}`;
    return this.uploadObject(
      AVATARS_BUCKET_NAME,
      key,
      file.buffer,
      file.mimetype,
    );
  }

  async uploadCategoryImage(
    slug: string,
    body: Buffer,
    contentType: string,
    ext: string,
  ) {
    const key = `${slug}.${ext}`;
    return this.uploadObject(CATEGORIES_BUCKET_NAME, key, body, contentType);
  }

  async uploadThumbnailImage(streamId: string, body: Buffer) {
    const key = `${streamId}.jpg`;
    return this.uploadObject(THUMBNAILS_BUCKET_NAME, key, body, 'image/jpeg');
  }

  getAvatarUrl(key: string): string {
    return this.buildPublicUrl(AVATARS_BUCKET_NAME, key);
  }

  getCategoryImageUrl(key: string): string {
    return this.buildPublicUrl(CATEGORIES_BUCKET_NAME, key);
  }

  getThumbnailImageUrl(key: string): string {
    return this.buildPublicUrl(THUMBNAILS_BUCKET_NAME, key);
  }

  private async ensureBucketExists(bucketName: string) {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: bucketName }));
      return;
    } catch {
      // bucket does not exist
    }

    await this.client.send(new CreateBucketCommand({ Bucket: bucketName }));

    await this.client.send(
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

    this.logger.log(`Created a bucket:  ${bucketName}`);
  }

  private async uploadObject(
    bucket: string,
    key: string,
    body: Buffer,
    contentType: string,
  ) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
    return key;
  }

  private buildPublicUrl(bucket: string, key: string) {
    const publicBase =
      this.configService.getOrThrow<string>('MINIO_PUBLIC_URL');
    return `${publicBase}/${bucket}/${key}`;
  }
}
