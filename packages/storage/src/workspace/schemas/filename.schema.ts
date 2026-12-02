import { z } from "zod";

export const filenameSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine(
    (name) =>
      name !== "." &&
      name !== ".." &&
      !name.includes("/") &&
      !name.includes("\\") &&
      !/[\p{Cc}]/u.test(name),
    "Expected a filename without directories or control characters",
  );
