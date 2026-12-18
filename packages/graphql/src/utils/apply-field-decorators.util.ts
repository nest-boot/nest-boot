import type { Abstract } from "@nestjs/common";

import { Directive } from "../decorators/directive.decorator.js";
import { Extensions } from "../decorators/extensions.decorator.js";
import type { PropertyMetadata } from "../schema-builder/interfaces/property-metadata.interface.js";

/**
 *
 * @param targetClass Class declaring the member.
 * @param item Declaration being compiled.
 */
export function applyFieldDecorators(
  targetClass: Abstract<object>,
  item: PropertyMetadata,
) {
  if (item.extensions && Object.keys(item.extensions).length > 0) {
    Extensions(item.extensions)(targetClass.prototype, item.name);
  }
  if (item.directives?.length) {
    item.directives.forEach((directive) => {
      Directive(directive.sdl)(targetClass.prototype, item.name);
    });
  }
}
