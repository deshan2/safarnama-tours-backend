import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/roles.decorator';
import { DashboardService } from './dashboard.service';
@ApiTags('Admin dashboard') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Controller('admin/dashboard')
export class DashboardController { constructor(private readonly dashboard: DashboardService) {} @Get('overview') @RequirePermissions('dashboard.view') overview() { return this.dashboard.overview(); } }
