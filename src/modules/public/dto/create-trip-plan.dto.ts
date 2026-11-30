import { IsDateString, IsEmail, IsInt, IsNumber, IsOptional, IsString, IsObject, Min, MinLength } from 'class-validator';
export class CreateTripPlanDto {
  @IsString() @MinLength(2) name!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() destination?: string;
  @IsOptional() @IsString() departureCity?: string;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() endDate?: string;
  @IsOptional() @IsInt() @Min(1) travellerCount?: number;
  @IsOptional() @IsNumber() @Min(0) budget?: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsObject() preferences?: Record<string, unknown>;
  @IsOptional() @IsString() message?: string;
  @IsOptional() @IsString() source?: string;
  @IsOptional() @IsString() campaign?: string;
  @IsOptional() @IsString() recaptchaToken?: string;
}
