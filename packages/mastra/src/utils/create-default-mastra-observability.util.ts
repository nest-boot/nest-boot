import {
  MastraStorageExporter,
  Observability,
  SensitiveDataFilter,
} from "@mastra/observability";

/**
 * Builds the default Mastra observability instance exporting traces to Mastra storage.
 * @returns Default `Observability` instance
 */
export function createDefaultMastraObservability(): Observability {
  return new Observability({
    configs: {
      default: {
        serviceName: "mastra",
        exporters: [new MastraStorageExporter()],
        spanOutputProcessors: [new SensitiveDataFilter()],
      },
    },
  });
}
