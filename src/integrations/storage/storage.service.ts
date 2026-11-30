import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { basename } from 'node:path';
@Injectable()
export class StorageService {
  constructor(private readonly config: ConfigService) {}
  publicUrl(filename: string) { return `/uploads/${encodeURIComponent(basename(filename))}`; }
  uploadDirectory() { return this.config.get<string>('UPLOAD_DIR') ?? 'uploads'; }
}
