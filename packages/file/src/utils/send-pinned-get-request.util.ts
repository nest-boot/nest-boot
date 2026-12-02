import {
  type ClientRequest,
  type IncomingMessage,
  request as httpRequest,
} from "node:http";
import { request as httpsRequest } from "node:https";

import {
  type HttpException,
  ServiceUnavailableException,
} from "@nestjs/common";

import type { ResolvedHostAddress } from "../interfaces/resolved-host-address.interface.js";
import { abortException } from "./abort-exception.util.js";

/**
 * Performs a single isolated HTTP(S) GET request pinned to the pre-validated IP addresses.
 * @param url - Target URL.
 * @param pinned - Non-empty list of validated IP addresses and families.
 * @param timeoutMs - Remaining deadline in milliseconds.
 * @param signal - Effective abort signal.
 * @param timeoutError - Deadline timeout exception.
 * @returns HTTP response stream once headers arrive.
 */
export function sendPinnedGetRequest(
  url: URL,
  pinned: ResolvedHostAddress[],
  timeoutMs: number,
  signal: AbortSignal,
  timeoutError: HttpException,
): Promise<IncomingMessage> {
  const requestFn = url.protocol === "https:" ? httpsRequest : httpRequest;
  const primary = pinned[0];

  return new Promise<IncomingMessage>((resolve, reject) => {
    let settled = false;
    const fail = (error: Error) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };

    const req: ClientRequest = requestFn(
      url,
      {
        agent: false,
        headers: {
          "accept-encoding": "identity",
        },
        method: "GET",
        signal,
        timeout: timeoutMs,
        lookup: (_hostname, lookupOptions, callback) => {
          if (lookupOptions.all) {
            callback(null, pinned);
            return;
          }
          /* v8 ignore next -- Node 20+ passes { all: true } by default */
          callback(null, primary.address, primary.family);
        },
      },
      (res) => {
        settled = true;
        resolve(res);
      },
    );

    req.once("timeout", () => {
      req.destroy();
      fail(timeoutError);
    });
    req.once("error", () => {
      fail(
        signal.aborted
          ? abortException(signal, timeoutError)
          : new ServiceUnavailableException(
              "Failed to fetch external file URL",
            ),
      );
    });
    req.once("close", () => {
      fail(
        signal.aborted
          ? abortException(signal, timeoutError)
          : new ServiceUnavailableException(
              "Failed to fetch external file URL",
            ),
      );
    });
    req.end();
  });
}
