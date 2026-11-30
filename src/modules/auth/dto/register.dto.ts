import { IsEmail, IsOptional, IsString, MinLength, MaxLength, Matches } from 'class-validator';
export class RegisterDto {
  @IsString() @MinLength(2) @MaxLength(80) firstName!: string;
  @IsString() @MinLength(2) @MaxLength(80) lastName!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() @Matches(/^\+?[0-9 ()-]{7,20}$/) phone?: string;
  @IsString() @MinLength(10) @MaxLength(128) password!: string;
  @IsOptional() @IsString() preferredLocale?: string;
  @IsOptional() @IsString() preferredCurrency?: string;
}
