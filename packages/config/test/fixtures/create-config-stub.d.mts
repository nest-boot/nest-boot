import type { ConfigService } from "@nest-boot/config";

export function createConfigStub(
  values?: Record<string, string | undefined>,
): ConfigService;
