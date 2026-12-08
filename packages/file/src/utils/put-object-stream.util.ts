import { Readable } from "node:stream";

import {
  AbortMultipartUploadCommand,
  CreateMultipartUploadCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

import type { UploadFileOptions } from "../interfaces/upload-file-options.interface.js";
import type { FileData } from "../types/file-data.type.js";
import { asError } from "./as-error.util.js";
import { destroyReadableSafely } from "./destroy-readable-safely.util.js";
import { linkedAbortController } from "./linked-abort-controller.util.js";
import { resolveSafeContentDisposition } from "./resolve-safe-content-disposition.util.js";
import { uploadBody } from "./upload-body.util.js";

interface PutObjectStreamParams {
  bucket: string;
  client: S3Client;
  contentType: string;
  data: FileData;
  maxBytes?: number;
  objectKey: string;
  options: Omit<
    UploadFileOptions,
    "contentType" | "extension" | "signal" | "timeout"
  >;
  signal?: AbortSignal;
}

/**
 * Streams file data to S3 via AWS SDK multipart Upload with linked abort handling.
 * @param params - S3 client, target bucket/key, source data, content type, and upload options.
 */
export async function putObjectStream(
  params: PutObjectStreamParams,
): Promise<void> {
  const {
    bucket,
    client,
    contentType,
    data,
    maxBytes,
    objectKey,
    options,
    signal,
  } = params;
  const {
    ContentDisposition: rawContentDisposition,
    encoding,
    leavePartsOnError,
    partSize,
    queueSize,
    ...putObjectOptions
  } = options;
  const body = uploadBody(data, encoding, maxBytes);
  if (body instanceof Readable && body.errored) {
    throw asError(body.errored);
  }
  const { controller, dispose } = linkedAbortController(signal);
  const destroySourceOnAbort = () => {
    const abortError = asError(
      controller.signal.reason ?? new Error("Upload aborted."),
    );
    if (body instanceof Readable) {
      destroyReadableSafely(body, abortError);
    }
    if (data instanceof Readable && data !== body) {
      destroyReadableSafely(data, abortError);
    }
  };
  if (controller.signal.aborted) {
    destroySourceOnAbort();
    dispose();
    throw asError(controller.signal.reason ?? new Error("Upload aborted."));
  }
  controller.signal.addEventListener("abort", destroySourceOnAbort, {
    once: true,
  });

  let multipartAborted = false;
  const cancellableClient = {
    config: client.config,
    send: async (
      command: unknown,
      requestOptions?: { abortSignal?: AbortSignal },
    ) => {
      if (command instanceof AbortMultipartUploadCommand) {
        multipartAborted = true;
        return await client.send(command, requestOptions);
      }
      if (command instanceof CreateMultipartUploadCommand) {
        const { controller: initController, dispose: disposeInit } =
          linkedAbortController(undefined, 10_000);
        const createPromise = client.send(command, {
          ...requestOptions,
          abortSignal: initController.signal,
        });
        createPromise.then(
          (res) => {
            disposeInit();
            if (
              controller.signal.aborted &&
              !leavePartsOnError &&
              !multipartAborted &&
              res.UploadId
            ) {
              multipartAborted = true;
              void client
                .send(
                  new AbortMultipartUploadCommand({
                    Bucket: bucket,
                    Key: objectKey,
                    UploadId: res.UploadId,
                  }),
                )
                .catch(() => undefined);
            }
          },
          () => {
            disposeInit();
          },
        );
        return await createPromise;
      }
      return await client.send(command as Parameters<S3Client["send"]>[0], {
        ...requestOptions,
        abortSignal: controller.signal,
      });
    },
  } as S3Client;

  const safeDisposition = resolveSafeContentDisposition(
    contentType,
    rawContentDisposition,
  );
  const upload = new Upload({
    client: cancellableClient,
    params: {
      ...putObjectOptions,
      Bucket: bucket,
      CacheControl: putObjectOptions.CacheControl ?? "no-store",
      ...(safeDisposition ? { ContentDisposition: safeDisposition } : {}),
      Key: objectKey,
      Body: body,
      ContentType: contentType,
    },
    abortController: controller,
    leavePartsOnError,
    partSize,
    queueSize,
  });

  try {
    await upload.done();
  } finally {
    controller.signal.removeEventListener("abort", destroySourceOnAbort);
    dispose();
  }
}
