import { ConflictException, Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../database/prisma.service';
import { hashPassword, verifyPassword, randomToken } from '../../common/utils/crypto';
import { createHmac } from 'node:crypto';
import { EmailService } from '../../integrations/email/email.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService, private readonly config: ConfigService, private readonly email: EmailService) {}
  private refreshHash(token:string){return createHmac('sha256',this.config.getOrThrow<string>('JWT_REFRESH_SECRET')).update(token).digest('hex');}
  private async claims(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { userRoles: { where: { status: 'ACTIVE' }, include: { role: { include: { permissions: { include: { permission: true } } } } } } } });
    if (!user || user.status !== 'ACTIVE' || user.deletedAt) throw new ForbiddenException('Account is not active');
    const roles = user.userRoles.map(x => x.role.name);
    const permissions = [...new Set(user.userRoles.flatMap(x => x.role.permissions.map(p => p.permission.key)))];
    const payload = { sub: user.id, email: user.email, roles, permissions };
    const accessToken = await this.jwt.signAsync(payload, { secret: this.config.getOrThrow('JWT_ACCESS_SECRET'), expiresIn: this.config.get<string>('JWT_ACCESS_TTL', '15m') as any });
    const refreshToken = randomToken();
    const days = this.config.get<number>('JWT_REFRESH_DAYS', 7);
    await this.prisma.refreshToken.create({ data: { userId: user.id, tokenHash: this.refreshHash(refreshToken), expiresAt: new Date(Date.now() + days * 86400000) } });
    const { passwordHash: _secret, userRoles: _roles, ...safeUser } = user;
    return { user: safeUser, accessToken, refreshToken, tokenType: 'Bearer', expiresIn: this.config.get<string>('JWT_ACCESS_TTL', '15m') };
  }
  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase().trim();
    const [language,currency] = await Promise.all([this.prisma.language.findFirst({where:{code:dto.preferredLocale ?? 'en',isActive:true}}),this.prisma.currency.findFirst({where:{code:dto.preferredCurrency ?? 'PKR',isActive:true}})]);
    if (!language || !currency) throw new ConflictException('Selected language or currency is not available');
    if (await this.prisma.user.findUnique({ where: { email } })) throw new ConflictException('Email is already registered');
    const user = await this.prisma.user.create({ data: { firstName: dto.firstName.trim(), lastName: dto.lastName.trim(), email, phone: dto.phone?.trim(), passwordHash: hashPassword(dto.password), preferredLocale: dto.preferredLocale ?? 'en', preferredCurrency: dto.preferredCurrency ?? 'PKR', profile: { create: {} }, userRoles: { create: { role: { connectOrCreate: { where: { name: 'Customer' }, create: { name: 'Customer', description: 'Customer account access', isSystem: true } } } } } } });
    await this.prisma.activityLog.create({ data: { userId: user.id, action: 'REGISTER', module: 'auth', description: 'Customer account registered' } });
    const verifyToken = await this.jwt.signAsync({ sub: user.id, purpose: 'email-verification' }, { secret: this.config.getOrThrow<string>('JWT_RESET_SECRET'), expiresIn: '24h' });
    const verifyUrl = `${this.config.get<string>('FRONTEND_URL', 'http://localhost:3000')}/verify-email?token=${encodeURIComponent(verifyToken)}`;
    await this.email.send(user.email, 'Verify your Safarnama account', `<p>Welcome to Safarnama Tours.</p><p><a href="${verifyUrl}">Verify email address</a></p>`, 'email-verification');
    return this.claims(user.id);
  }
  async login(dto: LoginDto, ipAddress?: string, userAgent?: string) {
    const identifier=(dto.identifier??dto.email??dto.phone??'').trim();
    if(!identifier)throw new UnauthorizedException('Email or phone number is required');
    const user = await this.prisma.user.findFirst({ where: { OR: [{ email: identifier.toLowerCase() }, { phone: identifier }] } });
    if (user) { const recentFailures=await this.prisma.loginHistory.count({where:{userId:user.id,success:false,createdAt:{gte:new Date(Date.now()-15*60*1000)}}}); if(recentFailures>=10) throw new UnauthorizedException('Too many failed attempts. Try again in 15 minutes.'); }
    const valid = !!user?.passwordHash && verifyPassword(dto.password, user.passwordHash);
    if (user) await this.prisma.loginHistory.create({ data: { userId: user.id, ipAddress, userAgent, success: valid, failureReason: valid ? null : 'Invalid credentials' } });
    if (!valid || !user) throw new UnauthorizedException('Invalid email or password');
    if (user.status !== 'ACTIVE' || user.deletedAt) throw new ForbiddenException('Account is not active');
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return this.claims(user.id);
  }
  async refresh(refreshToken: string) {
    const tokenHash = this.refreshHash(refreshToken);
    const record = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!record || record.revokedAt || record.expiresAt <= new Date()) throw new UnauthorizedException('Refresh token is invalid or expired');
    const consumed = await this.prisma.refreshToken.updateMany({ where: { id: record.id, revokedAt: null, expiresAt: { gt: new Date() } }, data: { revokedAt: new Date() } });
    if (consumed.count !== 1) throw new UnauthorizedException('Refresh token has already been used');
    return this.claims(record.userId);
  }
  async logout(refreshToken?: string) {
    if (refreshToken) await this.prisma.refreshToken.updateMany({ where: { tokenHash: this.refreshHash(refreshToken), revokedAt: null }, data: { revokedAt: new Date() } });
    return { loggedOut: true };
  }


  async changePassword(userId:string,currentPassword:string,newPassword:string){
    const user=await this.prisma.user.findUnique({where:{id:userId}});
    if(!user?.passwordHash||!verifyPassword(currentPassword,user.passwordHash))throw new UnauthorizedException('Current password is incorrect');
    if(currentPassword===newPassword)throw new ConflictException('New password must be different from the current password');
    await this.prisma.user.update({where:{id:userId},data:{passwordHash:hashPassword(newPassword)}});
    await this.prisma.refreshToken.updateMany({where:{userId,revokedAt:null},data:{revokedAt:new Date()}});
    return {passwordChanged:true,reauthenticationRequired:true};
  }
  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
    if (user && user.status === 'ACTIVE') {
      const token = await this.jwt.signAsync({ sub: user.id, purpose: 'password-reset' }, { secret: this.config.getOrThrow<string>('JWT_RESET_SECRET'), expiresIn: '15m' });
      const url = `${this.config.get<string>('FRONTEND_URL', 'http://localhost:3000')}/password/reset?token=${encodeURIComponent(token)}`;
      await this.email.send(user.email, 'Reset your Safarnama password', `<p>Use this secure link within 15 minutes:</p><p><a href="${url}">Reset password</a></p>`, 'password-reset');
    }
    return { message: 'If the account exists, password reset instructions have been sent.' };
  }
  async resetPassword(token: string, password: string) {
    let payload: any;
    try { payload = await this.jwt.verifyAsync(token, { secret: this.config.getOrThrow<string>('JWT_RESET_SECRET') }); } catch { throw new UnauthorizedException('Password reset link is invalid or expired'); }
    if (payload.purpose !== 'password-reset') throw new UnauthorizedException('Invalid reset token');
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || Math.floor(user.updatedAt.getTime() / 1000) > payload.iat) throw new UnauthorizedException('Password reset link has already been used');
    await this.prisma.user.update({ where: { id: payload.sub }, data: { passwordHash: hashPassword(password) } });
    await this.prisma.refreshToken.updateMany({ where: { userId: payload.sub, revokedAt: null }, data: { revokedAt: new Date() } });
    return { passwordReset: true };
  }
  async verifyEmail(token: string) {
    let payload: any;
    try { payload = await this.jwt.verifyAsync(token, { secret: this.config.getOrThrow<string>('JWT_RESET_SECRET') }); } catch { throw new UnauthorizedException('Verification link is invalid or expired'); }
    if (payload.purpose !== 'email-verification') throw new UnauthorizedException('Invalid verification token');
    await this.prisma.user.update({ where: { id: payload.sub }, data: { emailVerifiedAt: new Date() } });
    return { emailVerified: true };
  }
  async me(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { profile: true, userRoles: { where: { status: 'ACTIVE' }, include: { role: true } } } });
    if (!user || user.deletedAt) throw new UnauthorizedException();
    const { passwordHash: _password, ...safe } = user;
    return safe;
  }
}
