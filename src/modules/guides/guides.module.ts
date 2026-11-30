import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { GuideSelfController } from './guide-self.controller';
import { AdminGuideApplicationsController } from './admin-guide-applications.controller';

@Module({
  imports: [JwtModule],
  controllers: [GuideSelfController, AdminGuideApplicationsController],
})
export class GuidesModule {}