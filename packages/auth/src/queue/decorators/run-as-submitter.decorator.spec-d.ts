import { BaseJob } from "@nest-boot/queue";
import { z } from "zod";

import { RunAsSubmitter } from "./run-as-submitter.decorator.js";

@RunAsSubmitter()
export class ReportJob extends BaseJob {
  readonly payloadSchema = z.strictObject({ id: z.string() });
}

// @ts-expect-error A matching schema alone does not make a class a BaseJob.
@RunAsSubmitter()
export class OtherProvider {
  readonly payloadSchema = z.strictObject({ id: z.string() });
}

// @ts-expect-error Only job definitions can capture the submitter.
@RunAsSubmitter()
export class ReportProcessor {
  process() {
    return "done";
  }
}
