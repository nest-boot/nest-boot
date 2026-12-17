/**
 * Reads GraphQL results from a completed graphql-sse stream.
 * @param body - Response text including keepalive and completion frames.
 * @returns The payload of each next event.
 */
export function sseEvents(body: string): unknown[] {
  return body
    .split("\n")
    .filter((line) => line.startsWith("data: {"))
    .map((line) => JSON.parse(line.slice(6)) as unknown);
}
