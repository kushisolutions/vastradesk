import { Injectable } from '@nestjs/common';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomBytes } from 'crypto';

@Injectable()
export class R2StorageService {
  private client: S3Client | null = null;

  constructor() {
    if (process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY) {
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: process.env.R2_ACCESS_KEY_ID,
          secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
        },
      });
    }
  }

  async createPresignedUpload(tenantId: string, contentType = 'image/jpeg') {
    const key = `${tenantId}/stains/${Date.now()}-${randomBytes(6).toString('hex')}.jpg`;
    if (!this.client) {
      return { configured: false, uploadUrl: null, publicUrl: null, key };
    }

    const command = new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME || 'dryclean-media',
      Key: key,
      ContentType: contentType,
    });
    const uploadUrl = await getSignedUrl(this.client, command, { expiresIn: 120 });
    const publicBase = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');
    return {
      configured: true,
      uploadUrl,
      publicUrl: publicBase ? `${publicBase}/${key}` : key,
      key,
    };
  }
}
