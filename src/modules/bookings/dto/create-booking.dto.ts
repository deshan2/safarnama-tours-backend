import { ArrayMinSize, IsArray, IsDateString, IsEmail, IsEnum, IsInt, IsOptional, IsString, IsBoolean, IsObject, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
class TravellerInput {
  @IsString() @MinLength(2) passportName!: string;
  @IsOptional() @IsString() travellerId?: string;
  @IsOptional() @IsBoolean() saveToProfile?: boolean;
  @IsDateString() dateOfBirth!: string;
  @IsEnum(['MALE','FEMALE','OTHER']) gender!: 'MALE'|'FEMALE'|'OTHER';
  @IsOptional() @IsString() passportNumber?: string;
  @IsOptional() @IsDateString() passportExpiry?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsEnum(['ADULT','CHILD','INFANT']) travellerType?: 'ADULT'|'CHILD'|'INFANT';
}
export class CreateBookingDto {
  @IsString() packageId!: string;
  @IsString() departureId!: string;
  @IsString() @MinLength(1) currency!: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => TravellerInput) travellers!: TravellerInput[];
  @IsOptional() @IsArray() @IsString({ each: true }) addonIds?: string[];
  @IsOptional() @IsString() couponCode?: string;
  @IsOptional() @IsString() roomType?: string;
  @IsOptional() @IsString() specialRequests?: string;
  @IsOptional() @IsString() sessionId?: string;
  @IsOptional() @IsBoolean() termsAccepted?: boolean;
}
