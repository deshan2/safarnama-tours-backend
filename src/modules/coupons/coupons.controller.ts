import { Controller, Get } from "@nestjs/common";
import { CouponsService } from "./coupons.service";

@Controller("coupons")
export class CouponsController {
  constructor(private readonly service: CouponsService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }
}