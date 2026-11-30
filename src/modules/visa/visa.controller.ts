import { Controller, Get } from "@nestjs/common";
import { VisaService } from "./visa.service";

@Controller("visa")
export class VisaController {
  constructor(private readonly service: VisaService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }
}