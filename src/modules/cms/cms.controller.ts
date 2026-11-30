import { Controller, Get } from "@nestjs/common";
import { CmsService } from "./cms.service";

@Controller("cms")
export class CmsController {
  constructor(private readonly service: CmsService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }
}