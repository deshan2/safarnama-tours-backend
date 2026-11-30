import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { RefundsController } from './refunds.controller';
import { RefundsService } from './refunds.service';

@Module({
  imports: [JwtModule],
  controllers: [RefundsController],
  providers: [RefundsService],
})
export class RefundsModule {}