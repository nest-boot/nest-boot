import { CommandFactory } from "@nest-boot/command";

import { AppModule } from "./app.module.js";

await CommandFactory.run(AppModule);
