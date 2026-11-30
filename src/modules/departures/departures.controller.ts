import { Controller, Get } from "@nestjs/common";
import { DeparturesService } from "./departures.service";

@Controller("departures")
export class DeparturesController {
  constructor(private readonly service: DeparturesService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }
}