import { Body, Controller, Get, Patch, UseGuards, NotFoundException, BadRequestException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PrismaService } from '../../database/prisma.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { InputJsonValue } from '../../generated/prisma/internal/prismaNamespace';


class GuideProfileUpdateDto { @IsOptional() @IsString() @MaxLength(5000) bio?: string; @IsOptional() certifications?: InputJsonValue; @IsOptional() @IsInt() @Min(0) @Max(60) experienceYears?: number; @IsOptional() @IsBoolean() isAvailable?: boolean; }
class GuideLanguageDto { @IsString() @MaxLength(80) language!: string; @IsString() @MaxLength(40) proficiency!: string; }
class GuideLanguagesDto { @IsArray() @ValidateNested({each:true}) @Type(()=>GuideLanguageDto) languages!:GuideLanguageDto[]; }
@ApiTags('Guide portal') @ApiBearerAuth() @UseGuards(JwtAuthGuard) @Controller('guide')
export class GuideSelfController {
  constructor(private readonly prisma:PrismaService){}
  private async profile(user:any){const p=await this.prisma.guideProfile.findFirst({where:{userId:user.sub,deletedAt:null},include:{languages:true}});if(!p)throw new NotFoundException('Guide profile not found');return p;}
  @Get('me') async me(@CurrentUser() user:any){return this.profile(user);}
  @Patch('me') async update(@CurrentUser() user:any,@Body() dto:GuideProfileUpdateDto){const p=await this.profile(user);return this.prisma.guideProfile.update({where:{id:p.id},data:dto});}
  @Patch('me/languages') async updateLanguages(@CurrentUser() user:any,@Body() dto:GuideLanguagesDto){const p=await this.profile(user);if(dto.languages.length>20)throw new BadRequestException('A guide can list up to 20 languages');return this.prisma.$transaction(async tx=>{await tx.guideLanguage.deleteMany({where:{guideProfileId:p.id}});if(dto.languages.length)await tx.guideLanguage.createMany({data:dto.languages.map(item=>({...item,guideProfileId:p.id}))});return tx.guideLanguage.findMany({where:{guideProfileId:p.id},orderBy:{language:'asc'}});});}
  @Get('departures') async departures(@CurrentUser() user:any){const p=await this.profile(user);return this.prisma.departureGuide.findMany({where:{guideProfileId:p.id},include:{departure:{include:{package:{include:{translations:true,destination:{include:{translations:true}}}}}}},orderBy:{departure:{startDate:'asc'}}});}
}
