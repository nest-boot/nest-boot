/**
 * Checks whether a `Content-Disposition` header forces download as an attachment.
 * @param disposition - Raw `Content-Disposition` header string.
 * @returns True when the disposition type is `attachment`.
 */
export function isAttachmentDisposition(disposition: string): boolean {
  return (
    (disposition.split(";", 1)[0] ?? "").trim().toLowerCase() === "attachment"
  );
}
