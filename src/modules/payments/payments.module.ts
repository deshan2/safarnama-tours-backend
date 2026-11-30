import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaymentDocumentsController } from './payment-documents.controller';

@Module({
  imports: [JwtModule],
  controllers: [PaymentsController, PaymentDocumentsController],
  providers: [PaymentsService],
})
export class PaymentsModule {}