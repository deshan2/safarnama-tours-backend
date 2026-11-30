import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MediaController } from './media.controller';
import { AdminPrivateDocumentsController } from './admin-private-documents.controller';

@Module({
  imports: [JwtModule],
  controllers: [MediaController, AdminPrivateDocumentsController],
})
export class MediaModule {}