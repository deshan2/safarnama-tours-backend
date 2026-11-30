import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
@Injectable()
export class RecaptchaService {
  constructor(private readonly config:ConfigService){}
  async verify(token?:string,ip?:string){
    const secret=this.config.get<string>('RECAPTCHA_SECRET_KEY');
    if(!secret){if(this.config.get<string>('NODE_ENV')==='production')throw new BadRequestException('reCAPTCHA is not configured');return {verified:false,skipped:true};}
    if(!token)throw new BadRequestException('reCAPTCHA verification is required');
    const body=new URLSearchParams({secret,response:token,...(ip?{remoteip:ip}:{})});
    const response=await fetch('https://www.google.com/recaptcha/api/siteverify',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
    if(!response.ok)throw new BadRequestException('Could not verify reCAPTCHA');
    const result=await response.json() as {success?:boolean;score?:number};
    if(!result.success || (result.score!==undefined && result.score<0.5))throw new BadRequestException('reCAPTCHA verification failed');
    return {verified:true,score:result.score};
  }
}
