import { IsInt, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';
export class CreateReviewDto { @IsString() packageId!: string; @IsInt() @Min(1) @Max(5) rating!: number; @IsOptional() @IsString() title?: string; @IsOptional() @IsString() @MinLength(5) comment?: string; }
