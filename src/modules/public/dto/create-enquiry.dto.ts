import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class CreateEnquiryDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() subject?: string;
  @IsString() @MinLength(10) @MaxLength(5000) message!: string;
  @IsOptional() @IsString() source?: string;
  @IsOptional() @IsString() campaign?: string;
  @IsOptional() @IsString() recaptchaToken?: string;
  @IsOptional() @IsEnum(['CONTACT','TRIP_PLANNER','QUICK_ENQUIRY','GENERAL']) type?: string;
}
