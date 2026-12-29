import { KEYS, RangeApi } from "platejs";
import type { PlateEditor } from "platejs/react";
import type { InsertImages } from "./index.js";

export function imageInsertion(
  editor: PlateEditor,
  selection = editor.selection,
): InsertImages {
  const nodes = editor.children;
  const end = editor.api.end([]);
  if (!selection && end) selection = { anchor: end, focus: end };
  return (images) => {
    // A reset during an upload invalidates the original insertion point.
    if (editor.children !== nodes || !images.length) return;
    const blocks = images.map(({ filename, url }) => ({
      type: KEYS.img,
      url,
      caption: [{ text: filename }],
      children: [{ text: "" }],
    }));
    editor.tf.withoutNormalizing(() => {
      const index = selection
        ? RangeApi.start(selection).path[0]
        : nodes.length - 1;
      let at = index + 1;
      if (selection && nodes[index].type === KEYS.p) {
        editor.tf.select(selection);
        if (editor.api.isExpanded()) editor.tf.delete();
        if (!editor.api.string([index])) {
          editor.tf.removeNodes({ at: [index] });
          at = index;
        } else if (editor.api.isStart(editor.selection!.anchor, [index]))
          at = index;
        else if (!editor.api.isEnd(editor.selection!.anchor, [index]))
          editor.tf.splitNodes({ at: editor.selection!, always: true });
      }
      editor.tf.insertNodes(blocks, { at: [at] });
      const after = at + blocks.length;
      if (!editor.children[after] || editor.children[after].type === KEYS.img)
        editor.tf.insertNodes(
          { type: KEYS.p, children: [{ text: "" }] },
          { at: [after] },
        );
      editor.tf.select(editor.api.start([after]));
    });
  };
}
