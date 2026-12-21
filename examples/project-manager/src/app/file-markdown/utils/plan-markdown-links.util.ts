/**
 * Keep the original rows for images that are still in the Markdown.
 * @template T - Business attachment row.
 * @param current - Stored links for one issue or comment.
 * @param fileIds - Image IDs resolved from the new Markdown.
 * @returns Rows to remove and distinct IDs to attach.
 */
export function planMarkdownLinks<T extends { file: { id: string } }>(
  current: readonly T[],
  fileIds: readonly string[],
) {
  const add = new Set(fileIds);
  const remove = current.filter((link) => !add.delete(link.file.id));
  return { remove, add: [...add] };
}
