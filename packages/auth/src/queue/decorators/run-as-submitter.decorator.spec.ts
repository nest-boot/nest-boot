import { BaseJob, BaseQueue, Job, Queue } from "@nest-boot/queue";
import { Test } from "@nestjs/testing";
import { z } from "zod";

import { JobAuthService } from "../services/job-auth.service.js";
import { RunAsSubmitter } from "./run-as-submitter.decorator.js";

describe("RunAsSubmitter", () => {
  @Queue("reports")
  class ReportsQueue extends BaseQueue {}

  @RunAsSubmitter()
  @Job(ReportsQueue)
  class ExportJob extends BaseJob {
    readonly payloadSchema = z.strictObject({});
  }

  @Job(ReportsQueue)
  class CleanupJob extends BaseJob {
    readonly payloadSchema = z.strictObject({});
  }

  const queue = { provide: ReportsQueue, useValue: {} };

  it("requires the authorization provider for a decorated job", async () => {
    await expect(
      Test.createTestingModule({ providers: [queue, ExportJob] }).compile(),
    ).rejects.toThrow(/JobAuthService/);
  });

  it("injects authorization only on decorated jobs sharing the queue", async () => {
    const auth = { capture: vi.fn(), restore: vi.fn() };
    const app = await Test.createTestingModule({
      providers: [
        queue,
        ExportJob,
        CleanupJob,
        { provide: JobAuthService, useValue: auth },
      ],
    }).compile();
    try {
      expect(app.get(ExportJob).authorization).toBe(auth);
      expect(app.get(CleanupJob).authorization).toBeUndefined();
    } finally {
      await app.close();
    }
  });
});
