import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PublicController } from './public.controller';
import { PublicService } from './public.service';
import { RecaptchaService } from './recaptcha.service';

@Module({
  imports: [JwtModule],
  controllers: [PublicController],
  providers: [PublicService, RecaptchaService],
})
export class PublicModule {}