import { buildApp } from 'fauxqs';

export interface StagedUpload {
  url: string;
  resourceUrl: string;
  fields: { name: string; value: string }[];
}

/**
 * Runs the same multipart POST as an uploading browser.
 * @param upload - Presigned destination and policy fields returned by GraphQL.
 * @param content - File bytes to stage.
 * @param filename - Client file name.
 * @param type - MIME type requested when signing.
 */
export async function postStagedFile(
  upload: StagedUpload,
  content: Buffer,
  filename: string,
  type: string,
) {
  const form = new FormData();
  for (const { name, value } of upload.fields) {
    form.append(name, value);
  }
  form.append('file', new Blob([Uint8Array.from(content)], { type }), filename);
  const response = await fetch(upload.url, { method: 'POST', body: form });
  if (!response.ok) {
    throw new Error(
      `Staging failed (${response.status}): ${await response.text()}`,
    );
  }
  await response.body?.cancel();
}

/**
 * Isolates file objects per server fixture. The API and worker share this endpoint.
 * @param blocked - Paths whose deletion should fail until the retry test releases them.
 * @returns Loopback server with failure injection for retention tests.
 */
export function createFileStorage(
  blocked: Set<string>,
): ReturnType<typeof buildApp> {
  const app = buildApp({ logger: false });
  app.addHook('onRequest', async (request, reply) => {
    const url = new URL(request.url, 'http://localhost');
    if (request.method === 'DELETE' && blocked.has(url.pathname)) {
      return await reply
        .code(403)
        .type('application/xml')
        .send('<Error><Code>AccessDenied</Code></Error>');
    }
    // Fauxqs 2.15 does not apply S3 response header overrides on signed GETs.
    const cacheControl = url.searchParams.get('response-cache-control');
    if (request.method === 'GET' && cacheControl === 'no-store') {
      reply.header('cache-control', cacheControl);
    }
  });
  return app;
}
