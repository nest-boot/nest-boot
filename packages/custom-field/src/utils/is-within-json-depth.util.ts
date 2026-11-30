/**
 * @param value - The raw field value, before recursive JSON parsing.
 * @param maxDepth - Maximum number of nested objects and arrays, counting the root.
 * @returns Whether every container is within the limit.
 */
export function isWithinJsonDepth(value: unknown, maxDepth: number): boolean {
  if (value === null || typeof value !== "object") {
    return true;
  }

  const pending = [{ value, depth: 1 }];
  for (let current = pending.pop(); current; current = pending.pop()) {
    if (current.depth > maxDepth) {
      return false;
    }
    const children: unknown[] = Object.values(current.value);
    for (const child of children) {
      if (child !== null && typeof child === "object") {
        pending.push({ value: child, depth: current.depth + 1 });
      }
    }
  }
  return true;
}
