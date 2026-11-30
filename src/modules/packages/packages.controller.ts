import { Controller, Get } from "@nestjs/common";
import { PackagesService } from "./packages.service";

@Controller("packages")
export class PackagesController {
  constructor(private readonly service: PackagesService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }
}