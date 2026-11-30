import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { EmailService } from '../../integrations/email/email.service';
import { ConfigService } from '@nestjs/config';
import { RecaptchaService } from './recaptcha.service';
import { CreateEnquiryDto } from './dto/create-enquiry.dto';
import { CreateTripPlanDto } from './dto/create-trip-plan.dto';
import { parsePagination } from '../../common/utils/pagination';

@Injectable()
export class PublicService {
  constructor(private readonly prisma: PrismaService, private readonly email: EmailService, private readonly config: ConfigService, private readonly recaptcha: RecaptchaService) {}
  async destinations(query: any) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const where: any = { status: 'PUBLISHED', deletedAt: null };
    if (query.search) where.OR = [{ country: { contains: query.search, mode: 'insensitive' } }, { translations: { some: { name: { contains: query.search, mode: 'insensitive' } } } }];
    if (query.featured === 'true') where.isFeatured = true;
    if (query.region) where.region = query.region;
    const [items,total] = await this.prisma.$transaction([this.prisma.destination.findMany({ where, include: { translations: true, images: { orderBy: { sortOrder: 'asc' } }, attractions: { orderBy: { sortOrder: 'asc' } } }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }], skip, take: limit }), this.prisma.destination.count({ where })]);
    return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
  }
  async destinationBySlug(slug: string) {
    const item = await this.prisma.destination.findFirst({ where: { slug, status: 'PUBLISHED', deletedAt: null }, include: { translations: true, images: { orderBy: { sortOrder: 'asc' } }, attractions: true, packages: { where: { status: 'PUBLISHED', deletedAt: null }, include: { translations: true, images: true, departures: { where: { status: 'SCHEDULED', deletedAt: null, startDate: { gt: new Date() }, OR: [{ bookingDeadline: null }, { bookingDeadline: { gt: new Date() } }] }, orderBy: { startDate: 'asc' }, take: 5 } } } } });
    if (!item) throw new NotFoundException('Destination not found'); return item;
  }
  async packages(query: any) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const where: any = { status: 'PUBLISHED', deletedAt: null };
    const destinationFilter:any={};if(query.destination)destinationFilter.slug=query.destination;if(query.region)destinationFilter.region=query.region;if(Object.keys(destinationFilter).length)where.destination={is:destinationFilter};
    if (query.type) where.type = query.type;
    if (query.minPrice !== undefined || query.maxPrice !== undefined) where.basePrice = { ...(query.minPrice !== undefined ? { gte: Number(query.minPrice) } : {}), ...(query.maxPrice !== undefined ? { lte: Number(query.maxPrice) } : {}) };
    if (query.duration) where.durationDays = Number(query.duration);
    if (query.featured === 'true') where.isFeatured = true;
    if (query.search) where.OR = [{ slug: { contains: query.search, mode: 'insensitive' } }, { translations: { some: { title: { contains: query.search, mode: 'insensitive' } } } }];
    const [items,total] = await this.prisma.$transaction([this.prisma.tourPackage.findMany({ where, include: { translations: true, destination: { include: { translations: true } }, images: { orderBy: { sortOrder: 'asc' } }, prices: true, departures: { where: { status: 'SCHEDULED', deletedAt: null, startDate: { gt: new Date() }, OR: [{ bookingDeadline: null }, { bookingDeadline: { gt: new Date() } }] }, orderBy: { startDate: 'asc' }, take: 3 }, itinerary: true }, orderBy: [{ isFeatured: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }], skip, take: limit }), this.prisma.tourPackage.count({ where })]);
    return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
  }
  async packageBySlug(slug: string) {
    const item = await this.prisma.tourPackage.findFirst({ where: { slug, status: 'PUBLISHED', deletedAt: null }, include: { translations: true, destination: { include: { translations: true } }, images: true, itinerary: { orderBy: { dayNumber: 'asc' }, include: { hotel: true } }, hotels: { include: { hotel: true } }, faqs: { orderBy: { sortOrder: 'asc' } }, prices: { include: { season: true, occupancy: true } }, departures: { where: { status: 'SCHEDULED', deletedAt: null, startDate: { gt: new Date() }, OR: [{ bookingDeadline: null }, { bookingDeadline: { gt: new Date() } }] }, orderBy: { startDate: 'asc' } }, reviews: { where: { status: 'APPROVED' }, include: { user: { select: { firstName: true, lastName: true } } } } } });
    if (!item) throw new NotFoundException('Tour package not found'); return item;
  }
  async guides() { return this.prisma.guideProfile.findMany({ where: { isAvailable: true, deletedAt: null }, include: { user: { select: { firstName: true, lastName: true } }, languages: true }, orderBy: { rating: 'desc' } }); }
  async guideById(id: string) { const item = await this.prisma.guideProfile.findFirst({ where: { id, isAvailable: true, deletedAt: null }, include: { user: { select: { firstName: true, lastName: true } }, languages: true } }); if (!item) throw new NotFoundException('Guide not found'); return item; }
  async blog(query: any) { const { page, limit, skip } = parsePagination(query.page, query.limit); const where: any = { status: 'PUBLISHED', deletedAt: null, publishedAt: { lte: new Date() } }; if(query.category)where.category={is:{slug:String(query.category)}}; if(query.search)where.OR=[{title:{contains:String(query.search),mode:'insensitive'}},{translations:{some:{title:{contains:String(query.search),mode:'insensitive'}}}}]; const [items,total] = await this.prisma.$transaction([this.prisma.blogPost.findMany({ where, include: { category: true, tags: true, translations: true, author: { select: { firstName: true, lastName: true } } }, orderBy: { publishedAt: 'desc' }, skip, take: limit }), this.prisma.blogPost.count({ where })]); return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } }; }
  async blogBySlug(slug: string) { const item = await this.prisma.blogPost.findFirst({ where: { slug, status: 'PUBLISHED', deletedAt: null, publishedAt: { lte: new Date() } }, include: { category: true, tags: true, translations: true, author: { select: { firstName: true, lastName: true } }, comments: { where: { isApproved: true, deletedAt: null } } } }); if (!item) throw new NotFoundException('Article not found'); return item; }
  async faqs(locale = 'en') { return this.prisma.fAQ.findMany({ where: { isPublished: true, locale }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }); }
  async reviews(query: any) { const { page, limit, skip } = parsePagination(query.page, query.limit); const where: any = { status: 'APPROVED', deletedAt: null }; if(query.packageId)where.packageId=query.packageId; const [items,total] = await this.prisma.$transaction([this.prisma.review.findMany({ where, include: { user: { select: { firstName: true, lastName: true } }, package: { include: { translations: true } } }, orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }], skip, take: limit }), this.prisma.review.count({ where })]); return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } }; }
  async pages(slug: string) { const page = await this.prisma.cMSPage.findFirst({ where: { slug, status: 'PUBLISHED', deletedAt: null }, include: { translations: true } }); if (!page) throw new NotFoundException('Page not found'); return page; }
  async banners(position?: string) { return this.prisma.banner.findMany({ where: { status: 'PUBLISHED', ...(position ? { position } : {}), OR: [{ startsAt: null }, { startsAt: { lte: new Date() } }], AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: new Date() } }] }] }, orderBy: { sortOrder: 'asc' } }); }
  async gallery(query: any) { const limit=Number(query.limit??40);if(!Number.isInteger(limit)||limit<1||limit>100)throw new BadRequestException('Gallery limit must be between 1 and 100');return this.prisma.galleryMedia.findMany({ where: { isPublished: true, deletedAt: null, ...(query.category ? { category: query.category } : {}) }, orderBy: { sortOrder: 'asc' }, take: limit }); }
  async createEnquiry(dto: CreateEnquiryDto) {
    await this.recaptcha.verify(dto.recaptchaToken);
    const source=[dto.source??'website',dto.campaign?`campaign:${dto.campaign}`:undefined].filter(Boolean).join('|');
    const enquiry=await this.prisma.enquiry.create({data:{type:(dto.type as any)??'GENERAL',name:dto.name,email:dto.email,phone:dto.phone,subject:dto.subject,message:dto.message,source}});
    const staffEmail=this.config.get<string>('ENQUIRY_NOTIFICATION_EMAIL');
    const safe=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
    if(staffEmail)await this.email.send(staffEmail,`New Safarnama enquiry: ${dto.subject??dto.type??'Website lead'}`,`<p><strong>${safe(dto.name)}</strong></p><p>${safe(dto.email??'No email')} · ${safe(dto.phone??'No phone')}</p><p>${safe(dto.message)}</p><p>Source: ${safe(source)}</p>`,'new-enquiry');
    if(dto.email)await this.email.send(dto.email,'We received your Safarnama enquiry',`<p>Thank you ${safe(dto.name)}. Our team has received your message and will contact you soon.</p>`,'enquiry-acknowledgement');
    return enquiry;
  }
  async createTripPlan(dto: CreateTripPlanDto) {
    await this.recaptcha.verify(dto.recaptchaToken);
    if(dto.startDate&&dto.endDate&&new Date(dto.startDate)>new Date(dto.endDate))throw new BadRequestException('Trip end date must be after the start date');
    const [request]=await this.prisma.$transaction([
      this.prisma.tripPlanRequest.create({data:{name:dto.name,email:dto.email,phone:dto.phone,destination:dto.destination,departureCity:dto.departureCity,startDate:dto.startDate?new Date(dto.startDate):undefined,endDate:dto.endDate?new Date(dto.endDate):undefined,travellerCount:dto.travellerCount,budget:dto.budget===undefined?undefined:new Prisma.Decimal(dto.budget),currency:dto.currency??'PKR',preferences:dto.preferences as any,message:dto.message}}),
      this.prisma.enquiry.create({data:{type:'TRIP_PLANNER',name:dto.name,email:dto.email,phone:dto.phone,subject:'Custom trip planner request',message:dto.message??`Trip request for ${dto.destination??'a destination'}`,source:[dto.source??'plan-my-trip',dto.campaign?`campaign:${dto.campaign}`:undefined].filter(Boolean).join('|')}}),
    ]);
    const staffEmail=this.config.get<string>('ENQUIRY_NOTIFICATION_EMAIL');
    const safe=(v:string)=>v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(new RegExp(String.fromCharCode(39),"g"),"&#39;"); if(staffEmail)await this.email.send(staffEmail,"New custom trip planner request",`<p>${safe(request.name)} · ${safe(request.email)}</p><p>Destination: ${safe(request.destination??"Not specified")}</p><p>Travellers: ${safe(String(request.travellerCount??"Not specified"))}</p>`,"new-trip-plan");
    return request;
  }
  async subscribe(email: string, name?: string) { const subscriber=await this.prisma.newsletterSubscriber.upsert({ where: { email: email.toLowerCase().trim() }, update: { name, isActive: true, unsubscribedAt: null }, create: { email: email.toLowerCase().trim(), name } }); await this.email.send(subscriber.email,'Welcome to Safarnama Tours','<p>Thank you for subscribing to Safarnama travel updates.</p>','newsletter-welcome'); return subscriber; }
  async unsubscribe(email:string){const subscriber=await this.prisma.newsletterSubscriber.findUnique({where:{email:email.toLowerCase().trim()}});if(!subscriber)return {unsubscribed:true};await this.prisma.newsletterSubscriber.update({where:{email:subscriber.email},data:{isActive:false,unsubscribedAt:new Date()}});return {unsubscribed:true};}
  async currencies() { return this.prisma.currency.findMany({ where: { isActive: true }, orderBy: { isDefault: 'desc' } }); }
  async currencyRates(base='PKR'){const rows=await this.prisma.exchangeRate.findMany({where:{baseCurrency:base.toUpperCase(),effectiveAt:{lte:new Date()}},orderBy:{effectiveAt:'desc'}});const latest=new Map<string,typeof rows[number]>();for(const row of rows)if(!latest.has(row.targetCurrency))latest.set(row.targetCurrency,row);return [...latest.values()];}
  async translations(locale='en',group?:string){const rows=await this.prisma.translation.findMany({where:{locale,...(group?{group}:{})},orderBy:{group:'asc'}});return rows.reduce((out:any,row)=>{out[row.group]??={};out[row.group][row.key]=row.value;return out;},{});}
  async languages() { return this.prisma.language.findMany({ where: { isActive: true }, orderBy: { isDefault: 'desc' } }); }

  async createReview(userId: string, dto: { packageId: string; rating: number; title?: string; comment?: string }) {
    const completed = await this.prisma.booking.findFirst({ where: { userId, packageId: dto.packageId, status: 'COMPLETED', deletedAt: null } });
    if (!completed) throw new NotFoundException('Reviews are available only to customers with a completed booking for this package');
    const existing = await this.prisma.review.findFirst({ where: { userId, packageId: dto.packageId, deletedAt: null } });
    if (existing) throw new ConflictException('You have already reviewed this package');
    return this.prisma.review.create({ data: { userId, packageId: dto.packageId, rating: dto.rating, title: dto.title, comment: dto.comment, status: 'PENDING', isVerified: true } });
  }
  async compareList(userId?: string, sessionId?: string) {
    if (!userId && !sessionId) throw new NotFoundException('A user or session is required');
    return this.prisma.packageComparison.findMany({ where: userId ? { userId } : { sessionId }, include: { package: { include: { translations: true, images: true, destination: { include: { translations: true } }, prices: true, departures: true } } }, orderBy: { createdAt: 'desc' } });
  }
  async compareAdd(packageId: string, userId?: string, sessionId?: string) {
    if (!userId && !sessionId) throw new NotFoundException('A user or session is required');
    const pkg = await this.prisma.tourPackage.findFirst({ where: { id: packageId, status: 'PUBLISHED', deletedAt: null } });
    if (!pkg) throw new NotFoundException('Published package not found');
    const existing = await this.prisma.packageComparison.findFirst({ where: { packageId, ...(userId ? { userId } : { sessionId }) } });
    if (existing) return existing;
    return this.prisma.packageComparison.create({ data: { packageId, userId, sessionId } });
  }
  async compareRemove(id: string, userId?: string, sessionId?: string) {
    const existing = await this.prisma.packageComparison.findFirst({ where: { id, ...(userId ? { userId } : { sessionId }) } });
    if (!existing) throw new NotFoundException('Comparison item not found');
    await this.prisma.packageComparison.delete({ where: { id } }); return { deleted: true };
  }
  async publicSettings() { const rows = await this.prisma.setting.findMany({ where: { isPublic: true } }); return Object.fromEntries(rows.map(row => [row.key, row.value])); }
  async applyGuide(userId: string, data: any) { const application=await this.prisma.guideApplication.create({ data: { userId, fullName: data.fullName, email: data.email, phone: data.phone, city: data.city, languages: data.languages, experience: data.experience, certifications: data.certifications } }); const staffEmail=this.config.get<string>("ENQUIRY_NOTIFICATION_EMAIL"); const safe=(v:string)=>v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(new RegExp(String.fromCharCode(39),"g"),"&#39;"); if(staffEmail)await this.email.send(staffEmail,"New tour guide application",`<p>${safe(application.fullName)} · ${safe(application.email)} · ${safe(application.phone)}</p>`,"guide-application"); return application; }

  async offers(){return this.prisma.offer.findMany({where:{status:'ACTIVE',startsAt:{lte:new Date()},endsAt:{gte:new Date()},deletedAt:null},orderBy:{createdAt:'desc'}});}
  async blogCategories(){return this.prisma.blogCategory.findMany({orderBy:{name:'asc'}});}
  async home(){const [banners,destinations,packages,reviews,articles]=await Promise.all([this.banners('HOME'),this.destinations({page:1,limit:6,featured:'true'}),this.packages({page:1,limit:6,featured:'true'}),this.reviews({page:1,limit:6}),this.blog({page:1,limit:3})]);return {banners,destinations:destinations.items,featuredPackages:packages.items,reviews:reviews.items,latestArticles:articles.items};}
  async explore(query:any){const destinations=await this.prisma.destination.findMany({where:{status:'PUBLISHED',deletedAt:null,latitude:{not:null},longitude:{not:null},...(query.search?{translations:{some:{name:{contains:String(query.search),mode:'insensitive'}}}}:{})},include:{translations:true,images:{take:1,orderBy:{sortOrder:'asc'}},packages:{where:{status:'PUBLISHED',deletedAt:null},select:{id:true,slug:true,basePrice:true,baseCurrency:true}}},orderBy:{sortOrder:'asc'},take:200});return destinations;}
  async searchAll(term:string){if(!term?.trim())return {destinations:[],packages:[],articles:[]};const q=term.trim();const [destinations,packages,articles]=await Promise.all([this.prisma.destination.findMany({where:{status:'PUBLISHED',deletedAt:null,OR:[{country:{contains:q,mode:'insensitive'}},{translations:{some:{name:{contains:q,mode:'insensitive'}}}}]},include:{translations:true,images:{take:1}},take:8}),this.prisma.tourPackage.findMany({where:{status:'PUBLISHED',deletedAt:null,OR:[{slug:{contains:q,mode:'insensitive'}},{translations:{some:{title:{contains:q,mode:'insensitive'}}}}]},include:{translations:true,images:{take:1},destination:{include:{translations:true}}},take:8}),this.prisma.blogPost.findMany({where:{status:'PUBLISHED',deletedAt:null,title:{contains:q,mode:'insensitive'}},include:{translations:true},take:5})]);return {destinations,packages,articles};}
  async visaInfo(country?: string) { return this.prisma.visaCountryInfo.findMany({ where: country ? { country: { contains: country, mode: 'insensitive' } } : {}, orderBy: { country: 'asc' } }); }
}
