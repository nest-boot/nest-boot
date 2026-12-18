import type { Abstract } from "@nestjs/common";
export interface DirectiveMetadata {
  sdl: string;
  target: Abstract<object>;
}
