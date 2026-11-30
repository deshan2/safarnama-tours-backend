import { IsEmail, IsString, MinLength, MaxLength } from 'class-validator';
export class ForgotPasswordDto { @IsEmail() email!: string; }
export class ResetPasswordDto { @IsString() @MinLength(20) token!: string; @IsString() @MinLength(10) @MaxLength(128) password!: string; }
export class VerifyEmailDto { @IsString() @MinLength(20) token!: string; }

export class ChangePasswordDto { @IsString() @MinLength(1) currentPassword!: string; @IsString() @MinLength(10) @MaxLength(128) newPassword!: string; }
