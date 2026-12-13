import type { JobExecution } from "@nest-boot/queue";
import { z } from "zod";

import { JobStatus } from "../enums/job-status.enum.js";
import { SyncJob } from "./sync.job.js";

it.each([
  { status: 123 },
  { status: "invalid" },
  { createdAt: { invalid: true } },
  { createdAt: -1 },
  { startedAt: "2026-01-01" },
  { finishedAt: 1.5 },
  { name: 123 },
  { failedReason: 123 },
  { data: [] },
])("rejects invalid history fields in the sync payload: %j", async (fields) => {
  await expect(
    new SyncJob().dataSchema.parseAsync({
      eventId: "1000-1",
      data: { queue: "email", jobId: "1", ...fields },
    }),
  ).rejects.toBeInstanceOf(z.ZodError);
});

it("validates complete and partial snapshots with inferred field types", async () => {
  await new SyncJob().dataSchema.parseAsync({
    eventId: "1000-1",
    data: {
      queue: "email",
      jobId: "1",
      status: JobStatus.COMPLETED,
      returnValue: { sent: true },
      finishedAt: 1000,
    },
  });
  await new SyncJob().dataSchema.parseAsync({
    eventId: "1000-2",
    data: {
      queue: "email",
      jobId: "1",
      name: "send",
      data: { userId: "alice" },
      status: JobStatus.ACTIVE,
      progress: { done: 1 },
      createdAt: 1000,
      startedAt: null,
      finishedAt: null,
      failedReason: null,
    },
  });
  type Snapshot = JobExecution<typeof SyncJob>["data"]["data"];
  expectTypeOf<Snapshot["status"]>().toEqualTypeOf<JobStatus | undefined>();
  expectTypeOf<Snapshot["createdAt"]>().toEqualTypeOf<number | undefined>();
  expectTypeOf<Snapshot["finishedAt"]>().toEqualTypeOf<
    number | null | undefined
  >();
});
