import { Controller, Get } from "@nestjs/common";
import { NewsletterService } from "./newsletter.service";

@Controller("newsletter")
export class NewsletterController {
  constructor(private readonly service: NewsletterService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }
}