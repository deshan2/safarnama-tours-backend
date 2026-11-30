import { IsString, IsOptional, MinLength, MaxLength } from 'class-validator';

export class AdminCreateVisaRequestDto {
  @IsString()
  userId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  country!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  visaType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;
}