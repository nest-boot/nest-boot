import type { z } from "zod";

import type { idCursor } from "../utils/decode-cursor.util.js";

export type Cursor = z.infer<typeof idCursor> & {
  value?: string | number | boolean | null;
};
