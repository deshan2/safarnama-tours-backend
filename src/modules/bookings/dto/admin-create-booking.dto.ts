import { IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateBookingDto } from './create-booking.dto';
export class AdminCreateBookingDto {
  @IsString() userId!: string;
  @ValidateNested() @Type(() => CreateBookingDto) booking!: CreateBookingDto;
}
