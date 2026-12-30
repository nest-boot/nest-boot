import type { JobContext } from "@nest-boot/queue";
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
  { payload: [] },
  { headers: { "trace-id": 42 } },
])("rejects invalid history fields in the sync payload: %j", async (fields) => {
  await expect(
    new SyncJob().payloadSchema.parseAsync({
      eventId: "1000-1",
      snapshot: { queue: "email", jobId: "1", ...fields },
    }),
  ).rejects.toBeInstanceOf(z.ZodError);
});

it("validates complete and partial snapshots with inferred field types", async () => {
  await new SyncJob().payloadSchema.parseAsync({
    eventId: "1000-1",
    snapshot: {
      queue: "email",
      jobId: "1",
      status: JobStatus.COMPLETED,
      returnValue: { sent: true },
      finishedAt: 1000,
    },
  });
  await new SyncJob().payloadSchema.parseAsync({
    eventId: "1000-2",
    snapshot: {
      queue: "email",
      jobId: "1",
      name: "send",
      payload: { userId: "alice" },
      headers: { language: "en", timezone: "UTC" },
      status: JobStatus.ACTIVE,
      progress: { done: 1 },
      createdAt: 1000,
      startedAt: null,
      finishedAt: null,
      failedReason: null,
    },
  });
  type Snapshot = JobContext<typeof SyncJob>["payload"]["snapshot"];
  expectTypeOf<Snapshot["status"]>().toEqualTypeOf<JobStatus | undefined>();
  expectTypeOf<Snapshot["createdAt"]>().toEqualTypeOf<number | undefined>();
  expectTypeOf<Snapshot["finishedAt"]>().toEqualTypeOf<
    number | null | undefined
  >();
});
