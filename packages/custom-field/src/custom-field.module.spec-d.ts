import { expectTypeOf } from "vitest";

import type { CustomFieldModule } from "./custom-field.module.js";

type RootOptions = Parameters<typeof CustomFieldModule.forRoot>[0];
expectTypeOf<{ unrecognized: boolean }>().not.toExtend<RootOptions>();
