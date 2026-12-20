import { Controller, Get } from "@nestjs/common";

@Controller()
export class GreetingController {
  /** @returns A greeting to test server hot reload. */
  @Get()
  greet() {
    return { message: "Hello from Nest!" };
  }
}
