import { NestContainer } from "@nestjs/core";

export type InjectableReplaceOptions = Parameters<NestContainer["replace"]>[1] &
  Record<string, unknown>;
