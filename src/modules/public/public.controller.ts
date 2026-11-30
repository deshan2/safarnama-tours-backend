import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsArray, IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateReviewDto } from './dto/create-review.dto';
import { PublicService } from './public.service';
import { CreateEnquiryDto } from './dto/create-enquiry.dto';
import { CreateTripPlanDto } from './dto/create-trip-plan.dto';
class GuideApplicationDto { @IsString() @MinLength(2) fullName!: string; @IsEmail() email!: string; @IsString() phone!: string; @IsOptional() @IsString() city?: string; @IsArray() languages!: string[]; @IsOptional() @IsString() experience?: string; @IsOptional() certifications?: unknown; }
class SubscribeDto { @IsEmail() email!: string; @IsOptional() @IsString() name?: string; }
class UnsubscribeDto { @IsEmail() email!: string; }
@ApiTags('Public website') @Controller()
export class PublicController {
  constructor(private readonly service: PublicService) {}
  @Get('home') home(){return this.service.home();}
  @Get('explore') explore(@Query() q:any){return this.service.explore(q);}
  @Get('search') search(@Query('q') q=''){return this.service.searchAll(q);}
  @Get('offers') offers(){return this.service.offers();}
  @Get('blog/categories') blogCategories(){return this.service.blogCategories();}
  @Get('destinations') destinations(@Query() q: any) { return this.service.destinations(q); }
  @Get('destinations/:slug') destination(@Param('slug') slug: string) { return this.service.destinationBySlug(slug); }
  @Get('tours') packages(@Query() q: any) { return this.service.packages(q); }
  @Get('tours/:slug') package(@Param('slug') slug: string) { return this.service.packageBySlug(slug); }
  @Get('packages') packagesAlias(@Query() q: any) { return this.service.packages(q); }
  @Get('packages/:slug') packageAlias(@Param('slug') slug: string) { return this.service.packageBySlug(slug); }
  @Get('guides') guides() { return this.service.guides(); }
  @Get('guides/:id') guide(@Param('id') id: string) { return this.service.guideById(id); }
  @Get('blog') blog(@Query() q: any) { return this.service.blog(q); }
  @Get('blog/:slug') blogPost(@Param('slug') slug: string) { return this.service.blogBySlug(slug); }
  @Get('faq') faqs(@Query('locale') locale = 'en') { return this.service.faqs(locale); }
  @Get('reviews') reviews(@Query() q: any) { return this.service.reviews(q); }
  @Get('pages/:slug') page(@Param('slug') slug: string) { return this.service.pages(slug); }
  @Get('banners') banners(@Query('position') position?: string) { return this.service.banners(position); }
  @Get('gallery') gallery(@Query() q: any) { return this.service.gallery(q); }
  @Post('enquiries') enquiry(@Body() dto: CreateEnquiryDto) { return this.service.createEnquiry(dto); }
  @Post('contact') contact(@Body() dto: CreateEnquiryDto) { return this.service.createEnquiry({ ...dto, type: 'CONTACT' }); }
  @Post('plan-my-trip') plan(@Body() dto: CreateTripPlanDto) { return this.service.createTripPlan(dto); }
  @Post('newsletter/unsubscribe') unsubscribe(@Body() dto:UnsubscribeDto){return this.service.unsubscribe(dto.email);}
  @Post('newsletter/subscribe') subscribe(@Body() dto: SubscribeDto) { return this.service.subscribe(dto.email, dto.name); }
  @Get('currencies') currencies() { return this.service.currencies(); }
  @Get('languages') languages() { return this.service.languages(); }
  @Get('currencies/rates') currencyRates(@Query('base') base='PKR'){return this.service.currencyRates(base);}
  @Get('translations/:locale') translations(@Param('locale') locale:string,@Query('group') group?:string){return this.service.translations(locale,group);}
  @Post('reviews') @ApiBearerAuth() @UseGuards(JwtAuthGuard) review(@CurrentUser() user: any, @Body() dto: CreateReviewDto) { return this.service.createReview(user.sub,dto); }
  @Post('guide-applications') @ApiBearerAuth() @UseGuards(JwtAuthGuard) guideApplication(@CurrentUser() user:any,@Body() dto: GuideApplicationDto) { return this.service.applyGuide(user.sub,dto); }
  @Get('compare') compare(@Query('sessionId') sessionId?: string) { return this.service.compareList(undefined,sessionId); }
  @Post('compare/:packageId') compareAdd(@Param('packageId') id: string,@Body('sessionId') sessionId?: string) { return this.service.compareAdd(id,undefined,sessionId); }
  @Delete('compare/:id') compareRemove(@Param('id') id: string,@Query('sessionId') sessionId?: string) { return this.service.compareRemove(id,undefined,sessionId); }
  @Get('settings/public') publicSettings() { return this.service.publicSettings(); }
  @Get('visa-info') visaInfo(@Query('country') country?: string) { return this.service.visaInfo(country); }
}
