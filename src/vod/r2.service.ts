import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';
import { createReadStream, createWriteStream } from 'fs';
import { stat } from 'fs/promises';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';

@Injectable()
export class R2Service {
  private readonly s3: S3Client;
  private readonly bucketName: string;

  constructor(private readonly configService: ConfigService) {
    this.bucketName = this.configService.getOrThrow<string>('R2_BUCKET_NAME');

    this.s3 = new S3Client({
      region: 'auto',
      endpoint: this.configService.getOrThrow<string>('R2_ENDPOINT'),
      credentials: {
        accessKeyId: this.configService.getOrThrow<string>('R2_ACCESS_KEY_ID'),
        secretAccessKey: this.configService.getOrThrow<string>(
          'R2_SECRET_ACCESS_KEY',
        ),
      },
    });
  }

  async testConnection() {
    await this.s3.send(
      new HeadBucketCommand({
        Bucket: this.bucketName,
      }),
    );

    return {
      success: true,
      message: 'Kết nối Cloudflare R2 thành công',
      bucket: this.bucketName,
    };
  }
  // Kiểm tra file có tồn tại trên R2 hay không
  async checkFileExists(key: string): Promise<boolean> {
    try {
      await this.s3.send(
        new HeadObjectCommand({
          Bucket: this.bucketName,
          Key: key,
        }),
      );

      return true;
    } catch (error: any) {
      if (
        error.name === 'NotFound' ||
        error.$metadata?.httpStatusCode === 404
      ) {
        return false;
      }

      throw error;
    }
  }
  async getFileBuffer(key: string): Promise<Buffer> {
    const response = await this.s3.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }),
    );

    if (!response.Body) {
      throw new Error('Không đọc được nội dung file từ R2');
    }

    const bytes = await response.Body.transformToByteArray();

    return Buffer.from(bytes);
  }
  async createUploadUrl(lessonId: number) {
    const rawKey = `videos/raw/${lessonId}/${randomUUID()}.mp4`;

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: rawKey,
      ContentType: 'video/mp4',
    });

    const uploadUrl = await getSignedUrl(this.s3, command, {
      expiresIn: 900,
    });

    return {
      uploadUrl,
      rawKey,
      method: 'PUT',
      contentType: 'video/mp4',
      expiresIn: 900,
    };
  }

  async downloadFile(key: string, destinationPath: string) {
    const result = await this.s3.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }),
    );

    if (!result.Body) {
      throw new Error(`Không tìm thấy file trên R2: ${key}`);
    }

    await pipeline(result.Body as Readable, createWriteStream(destinationPath));
  }

  async uploadFile(localPath: string, key: string, contentType: string) {
    const fileInfo = await stat(localPath);

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: createReadStream(localPath),
        ContentType: contentType,
        ContentLength: fileInfo.size,
      }),
    );

    return {
      key,
      size: fileInfo.size,
    };
  }
  // Đọc nội dung file từ R2
  async getFileText(key: string): Promise<string> {
    const result = await this.s3.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }),
    );

    if (!result.Body) {
      throw new Error(`Không tìm thấy file trên R2: ${key}`);
    }

    return result.Body.transformToString();
  }

  // Tạo URL tải file có chữ ký
  async createDownloadUrl(key: string, expiresIn = 3600): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    });

    return getSignedUrl(this.s3, command, {
      expiresIn,
    });
  }
}
