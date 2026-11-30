import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AdminResourcesController } from './admin-resources.controller';
import { AdminResourceService } from './admin-resource.service';
import { StaffRolesController } from './staff-roles.controller';
import { AdminSupportController } from './admin-support.controller';
import { AdminCustomersController } from './admin-customers.controller';
import { AdminVisaController } from './admin-visa.controller';
import { AdminVisaService } from './admin-visa.service';

@Module({
  imports: [JwtModule],
  controllers: [
    AdminResourcesController,
    StaffRolesController,
    AdminSupportController,
    AdminCustomersController,
    AdminVisaController,
  ],
  providers: [AdminResourceService, AdminVisaService],
})
export class AdminModule {}