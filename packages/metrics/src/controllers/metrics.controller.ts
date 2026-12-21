import { Controller, Get, Res } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { Registry } from "@prometheus-io/client";

/** Exposes Prometheus metrics collected in the module registry. */
@Controller()
export abstract class MetricsController {
  constructor(
    private readonly registry: Registry,
    private readonly httpAdapterHost: HttpAdapterHost,
  ) {}

  @Get()
  async getMetrics(
    @Res({ passthrough: true }) response: unknown,
  ): Promise<string> {
    this.httpAdapterHost.httpAdapter.setHeader(
      response,
      "Content-Type",
      this.registry.contentType,
    );

    return await this.registry.metrics();
  }
}
