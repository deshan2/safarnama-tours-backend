import { Controller, Get } from "@nestjs/common";
import { TranslationsService } from "./translations.service";

@Controller("translations")
export class TranslationsController {
  constructor(private readonly service: TranslationsService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }
}