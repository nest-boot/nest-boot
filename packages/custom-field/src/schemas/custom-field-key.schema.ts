import { z } from "zod";

export const customFieldKeySchema = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/);
export const customFieldKeysSchema = z.array(customFieldKeySchema).max(128);
