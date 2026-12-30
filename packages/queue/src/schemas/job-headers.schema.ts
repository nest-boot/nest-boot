import { z } from "zod";

export const jobHeadersSchema = z.record(z.string(), z.string());
