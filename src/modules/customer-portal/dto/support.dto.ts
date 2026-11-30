import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';
export class CreateSupportTicketDto { @IsString() @MinLength(4) subject!: string; @IsOptional() @IsString() category?: string; @IsOptional() @IsIn(['LOW','NORMAL','HIGH','URGENT']) priority?: string; @IsString() @MinLength(5) message!: string; }
export class SupportReplyDto { @IsString() @MinLength(2) message!: string; }
export class CreateVisaRequestDto { @IsString() @MinLength(2) country!: string; @IsOptional() @IsString() visaType?: string; @IsOptional() @IsString() notes?: string; }
