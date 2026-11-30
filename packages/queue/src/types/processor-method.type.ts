export type ProcessorMethod<J, R> = (
  job: J,
  token?: string,
  signal?: AbortSignal,
) => Promise<R>;
