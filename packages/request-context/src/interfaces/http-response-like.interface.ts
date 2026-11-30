export interface HttpResponseLike {
  headersSent?: boolean;
  appendHeader?(name: string, value: string): unknown;
  getHeader?(name: string): number | string | string[] | undefined;
  setHeader?(name: string, value: string | string[]): unknown;
}
