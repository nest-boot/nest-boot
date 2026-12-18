import type { ArrayElement } from "./array-element.type.js";

export type Union<T extends readonly any[]> = InstanceType<ArrayElement<T>>;
