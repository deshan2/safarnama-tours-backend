import { IsDateString, IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
export class TravellerDto {
  @IsString() @MinLength(2) firstName!: string;
  @IsString() @MinLength(2) lastName!: string;
  @IsString() @MinLength(2) passportName!: string;
  @IsDateString() dateOfBirth!: string;
  @IsEnum(['MALE','FEMALE','OTHER']) gender!: 'MALE'|'FEMALE'|'OTHER';
  @IsOptional() @IsString() passportNumber?: string;
  @IsOptional() @IsDateString() passportExpiry?: string;
  @IsOptional() @IsString() cnic?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() isPrimary?: boolean;
}
