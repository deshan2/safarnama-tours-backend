import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}
  private range(from?:string,to?:string){const start=from?new Date(from):new Date(new Date().getFullYear(),0,1);const end=to?new Date(to):new Date();if(to&&/^\d{4}-\d{2}-\d{2}$/.test(to))end.setUTCHours(23,59,59,999);if(Number.isNaN(start.getTime())||Number.isNaN(end.getTime())||start>end)throw new BadRequestException('Invalid report date range');return {start,end};}
  async sales(from?: string, to?: string, filters:any={}) {
    const {start,end}=this.range(from,to);
    const where:any={status:'COMPLETED',paidAt:{gte:start,lte:end},booking:{deletedAt:null}};
    const bookingWhere:any={deletedAt:null};if(filters.packageId)bookingWhere.packageId=filters.packageId;if(filters.destinationId)bookingWhere.package={is:{destinationId:filters.destinationId}};where.booking={is:bookingWhere};
    if(filters.staffId)where.receipt={is:{approvedById:filters.staffId}};
    const payments=await this.prisma.payment.findMany({where,include:{receipt:{include:{approvedBy:{select:{id:true,firstName:true,lastName:true}}}},booking:{include:{package:{include:{translations:true,destination:{include:{translations:true}}}},user:{select:{firstName:true,lastName:true,email:true}}}}},orderBy:{paidAt:'asc'}});
    const aggregate=(key:(p:any)=>string)=>{const values=new Map<string,number>();for(const payment of payments){const label=key(payment);const bucket=`${label} · ${payment.currency}`;values.set(bucket,(values.get(bucket)??0)+Number(payment.amount));}return [...values.entries()].map(([label,amount])=>({label,amount}));};
    const byMonth=aggregate(p=>p.paidAt?`${p.paidAt.getFullYear()}-${String(p.paidAt.getMonth()+1).padStart(2,'0')}`:'Unknown');
    const byPackage=aggregate(p=>p.booking.package.translations[0]?.title??p.booking.package.slug);
    const byDestination=aggregate(p=>p.booking.package.destination.translations[0]?.name??p.booking.package.destination.country);
    const byStaff=aggregate(p=>p.receipt?.approvedBy?`${p.receipt.approvedBy.firstName} ${p.receipt.approvedBy.lastName}`:'Online / Unassigned');
    const totalsByCurrency=aggregate(p=>'Total');
    return {range:{from:start,to:end},totalsByCurrency:totalsByCurrency.map(x=>({currency:x.label.split(' · ').pop(),amount:x.amount})),byMonth,byPackage,byDestination,byStaff,payments};
  }
  async bookings(from?: string, to?: string) {
    const {start,end}=this.range(from,to);
    const where:any={deletedAt:null,createdAt:{gte:start,lte:end}};
    return this.prisma.booking.findMany({where,include:{user:{select:{firstName:true,lastName:true,email:true}},package:{include:{translations:true,destination:true}},departure:true},orderBy:{createdAt:'desc'},take:5000});
  }
  private spreadsheetText(value: unknown): string {
    const text = String(value ?? '');
    return /^[\u0000-\u0020]*[=+\-@]/.test(text) ? `'${text}` : text;
  }
  private csvCell(value: unknown): string {
    return `"${this.spreadsheetText(value).replace(/"/g, '""')}"`;
  }
  async salesCsv(from?:string,to?:string,filters:any={}){const report=await this.sales(from,to,filters);const rows=[['Payment ID','Booking Ref','Paid At','Customer','Package','Destination','Amount','Currency','Method','Approved By'],...report.payments.map((p:any)=>[p.id,p.booking.reference,p.paidAt?.toISOString()??'',`${p.booking.user.firstName} ${p.booking.user.lastName}`,p.booking.package.slug,p.booking.package.destination.country,String(p.amount),p.currency,p.method,p.receipt?.approvedBy?`${p.receipt.approvedBy.firstName} ${p.receipt.approvedBy.lastName}`:''])];return rows.map(row=>row.map(v=>this.csvCell(v)).join(',')).join('\r\n');}
  async salesExcel(from?:string,to?:string,filters:any={}){const report=await this.sales(from,to,filters);const workbook=new ExcelJS.Workbook();workbook.creator='Safarnama Tours';workbook.created=new Date();const sheet=workbook.addWorksheet('Sales');sheet.columns=[{header:'Payment ID',key:'id',width:28},{header:'Booking Ref',key:'reference',width:24},{header:'Paid At',key:'paidAt',width:22},{header:'Customer',key:'customer',width:28},{header:'Package',key:'package',width:30},{header:'Destination',key:'destination',width:24},{header:'Amount',key:'amount',width:16},{header:'Currency',key:'currency',width:12},{header:'Method',key:'method',width:18},{header:'Approved By',key:'staff',width:24}];for(const p of report.payments)sheet.addRow({id:this.spreadsheetText(p.id),reference:this.spreadsheetText(p.booking.reference),paidAt:this.spreadsheetText(p.paidAt?.toISOString()??''),customer:this.spreadsheetText(`${p.booking.user.firstName} ${p.booking.user.lastName}`),package:this.spreadsheetText(p.booking.package.slug),destination:this.spreadsheetText(p.booking.package.destination.country),amount:Number(p.amount),currency:this.spreadsheetText(p.currency),method:this.spreadsheetText(p.method),staff:this.spreadsheetText(p.receipt?.approvedBy?`${p.receipt.approvedBy.firstName} ${p.receipt.approvedBy.lastName}`:'Online / Unassigned')});sheet.getRow(1).font={bold:true};sheet.views=[{state:'frozen',ySplit:1}];const buffer=await workbook.xlsx.writeBuffer();return Buffer.from(buffer);}
}
