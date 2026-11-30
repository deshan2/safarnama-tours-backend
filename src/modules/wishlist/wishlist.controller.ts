import { Controller, Get } from "@nestjs/common";
import { WishlistService } from "./wishlist.service";

@Controller("wishlist")
export class WishlistController {
  constructor(private readonly service: WishlistService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }
}