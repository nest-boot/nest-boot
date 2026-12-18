/* eslint-disable @typescript-eslint/no-unnecessary-type-parameters -- Preserve the typed getters of Nest ArgumentsHost. */
import { ArgumentsHost } from "@nestjs/common";

export interface GraphQLArgumentsHost extends ArgumentsHost {
  getRoot<T = any>(): T;
  getInfo<T = any>(): T;
  getArgs<T = any>(): T;
  getContext<T = any>(): T;
}
