import type { z } from "zod";

export type JsonValue = z.output<ReturnType<typeof z.json>>;
