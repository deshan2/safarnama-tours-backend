import { Controller, Get } from "@nestjs/common";
import { EnquiriesService } from "./enquiries.service";

@Controller("enquiries")
export class EnquiriesController {
  constructor(private readonly service: EnquiriesService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }
}