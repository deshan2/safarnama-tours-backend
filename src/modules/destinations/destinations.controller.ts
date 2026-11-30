import { Controller, Get } from "@nestjs/common";
import { DestinationsService } from "./destinations.service";

@Controller("destinations")
export class DestinationsController {
  constructor(private readonly service: DestinationsService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }
}