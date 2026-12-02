/**
 * Strips trailing slashes from bucket-bound endpoint URLs, or returns `endpointUrl` unchanged.
 * @param endpointUrl - Configured S3 endpoint URL.
 * @param bucketEndpoint - Whether the endpoint already identifies the bucket.
 * @returns Normalized endpoint URL, or `undefined` when omitted.
 */
export function normalizeBucketEndpointUrl(
  endpointUrl: string | undefined,
  bucketEndpoint: boolean,
): string | undefined {
  if (!endpointUrl || !bucketEndpoint) {
    return endpointUrl;
  }

  const url = new URL(endpointUrl);
  url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}
