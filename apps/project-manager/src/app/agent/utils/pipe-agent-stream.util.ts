import { pipeUIMessageStreamToResponse, type UIMessageChunk } from 'ai';
import type { Response } from 'express';

/**
 * Pipes an AI SDK UI stream and aborts generation when the client disconnects.
 * @param response - HTTP response for the current request.
 * @param createStream - Starts generation with the combined cancellation signal.
 * @param timeoutMs - Generation deadline in milliseconds.
 * @param headers - Additional headers such as the chat thread ID.
 */
export async function pipeAgentStream(
  response: Response,
  createStream: (
    signal: AbortSignal,
  ) => Promise<ReadableStream<UIMessageChunk>>,
  timeoutMs: number,
  headers?: Record<string, string>,
) {
  if (response.destroyed) {
    return;
  }
  const disconnect = new AbortController();
  const onClose = () => {
    if (!response.writableFinished) {
      disconnect.abort();
    }
  };
  response.once('close', onClose);
  try {
    const stream = await createStream(
      AbortSignal.any([disconnect.signal, AbortSignal.timeout(timeoutMs)]),
    );
    if (disconnect.signal.aborted) {
      await stream.cancel();
      return;
    }
    await pipeUIMessageStreamToResponse({
      response,
      stream,
      headers: { 'X-Accel-Buffering': 'no', ...headers },
    });
  } catch (error) {
    if (!disconnect.signal.aborted) {
      throw error;
    }
  } finally {
    response.off('close', onClose);
  }
}
