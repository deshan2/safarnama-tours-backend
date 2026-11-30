import { Controller, Get } from "@nestjs/common";
import { TravellersService } from "./travellers.service";

@Controller("travellers")
export class TravellersController {
  constructor(private readonly service: TravellersService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }
}