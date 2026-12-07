/**
 * Returns validated SMTP port, or undefined when absent.
 * @param value - Value to inspect or transform.
 * @returns Validated SMTP port, or undefined when absent.
 */
export function parsePort(value?: string | number): number | undefined {
  if (value === undefined || value === "") {
    return undefined;
  }
  const port = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("SMTP_PORT must be an integer between 1 and 65535");
  }
  return port;
}
