import { createServerFn } from "@tanstack/react-start";

import { currentTrace } from "./trace.server.js";

export const getTrace = createServerFn({ method: "GET" }).handler(() =>
  currentTrace(),
);
