import { z } from "zod";

import type { customCursor, idCursor } from "../cursor.js";

export type Cursor = z.infer<typeof idCursor> &
  Partial<z.infer<typeof customCursor>>;
