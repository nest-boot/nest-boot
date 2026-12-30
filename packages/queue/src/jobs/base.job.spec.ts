import { RequestContext } from "@nest-boot/request-context";
import { Test, type TestingModule } from "@nestjs/testing";
import type { JobsOptions } from "bullmq";
import * as fc from "fast-check";
import { z } from "zod";

import { Job } from "../decorators/job.decorator.js";
import { QUEUE_REF } from "../queue.constants.js";
import { BaseQueue } from "../queues/base.queue.js";
import { BaseJob } from "./base.job.js";

class ReportsQueue extends BaseQueue {}

class UnregisteredJob extends BaseJob {
  readonly payloadSchema = z.object({
    id: z
      .string()
      .min(1)
      .transform((id) => id.length),
    payload: z.unknown(),
  });
}

@Job(ReportsQueue)
class ReportJob extends UnregisteredJob {
  constructor() {
    super({ priority: 3, attempts: 2 });
  }
}

const auth = { subject: "u1", credential: "k1" };
@Job(ReportsQueue)
class ExportJob extends UnregisteredJob {
  override readonly authorization = {
    select: (headers: Record<string, string>) =>
      headers.subject ? headers : undefined,
    restore: vi.fn(),
    capture: vi.fn((): Record<string, string> => auth),
  };
}

describe("job submission", () => {
  const add = vi.fn(async (name: string, data: object, opts: JobsOptions) => ({
    name,
    data,
    opts,
    updateData: vi.fn(),
  }));
  const addBulk = vi.fn(
    async (items: { name: string; data: object; opts: JobsOptions }[]) =>
      items.map((item) => ({ ...item, updateData: vi.fn() })),
  );
  const upsertJobScheduler = vi.fn();
  let module: TestingModule;
  let plain: ReportJob;
  let job: ExportJob;
  const data = { id: "report", payload: { count: 1 } };
  const repeat = { every: 1000 };

  beforeAll(async () => {
    module = await Test.createTestingModule({
      providers: [
        ReportJob,
        ExportJob,
        {
          provide: ReportsQueue,
          useValue: { [QUEUE_REF]: { add, addBulk, upsertJobScheduler } },
        },
      ],
    }).compile();
    plain = module.get(ReportJob);
    job = module.get(ExportJob);
  });
  afterAll(async () => {
    await module.close();
  });
  beforeEach(() => {
    vi.clearAllMocks();
    job.authorization.capture.mockReset();
  });

  it("requires a registered name", () => {
    expect(() => new UnregisteredJob().name).toThrow(
      'Job class "UnregisteredJob" requires @Job().',
    );
  });

  it("snapshots every payload before yielding and attaches the batch headers", async () => {
    await fc.assert(
      fc.property(
        fc.array(
          fc.record({ id: fc.uuid(), payload: fc.jsonValue({ maxDepth: 2 }) }),
          { minLength: 1, maxLength: 4 },
        ),
        fc.constantFrom("UTC", "+08:00", "-03:30", "Asia/Shanghai"),
        async (batch, timezone) => {
          await RequestContext.run(
            async () => {
              RequestContext.setLanguage("fr");
              RequestContext.setTimezone(timezone);
              const items = batch.map((value) => ({
                payload: { id: value.id, payload: { value: value.payload } },
              }));
              const pending = job.addBulk(items);
              for (const item of items) {
                item.payload.payload.value = "changed";
              }
              const results = await pending;
              const sent = addBulk.mock.lastCall?.[0] ?? [];
              expect(new Set(sent.map((item) => item.opts.jobId)).size).toBe(
                batch.length,
              );
              const expected = batch.map(({ id, payload }) => ({
                id,
                payload: {
                  value: JSON.parse(JSON.stringify(payload)) as typeof payload,
                },
              }));
              expect(results.map((result) => result.data.payload)).toEqual(
                expected,
              );
              expect(sent).toEqual(
                expected.map((value) => ({
                  name: "export",
                  opts: { jobId: expect.any(String) },
                  data: {
                    payload: value,
                    headers: { language: "fr", timezone, ...auth },
                  },
                })),
              );
            },
            { type: "http" },
          );
        },
      ),
      { numRuns: 20 },
    );
  });

  it("captures the submitter and locale at call time, once per submission", async () => {
    const capture = job.authorization.capture;
    await expect(job.addBulk([])).resolves.toEqual([]);
    expect(capture).not.toHaveBeenCalled();
    const submitter = { ...auth };
    capture.mockImplementation(() => submitter);
    await RequestContext.run(
      async () => {
        RequestContext.setLanguage("fr");
        RequestContext.setTimezone("+08:00");
        const single = job.add(data);
        const batch = job.addBulk([{ payload: data }, { payload: data }]);
        const ordinary = plain.add(data);

        submitter.subject = "other";
        submitter.credential = "other-key";
        RequestContext.setLanguage("de");
        RequestContext.setTimezone("UTC");
        await Promise.all([single, batch, ordinary]);

        const locale = { language: "fr", timezone: "+08:00" };
        const expected = { payload: data, headers: { ...locale, ...auth } };
        expect(add).toHaveBeenCalledWith("export", expected, expect.anything());
        expect(add).toHaveBeenCalledWith(
          "report",
          { payload: data, headers: locale },
          expect.anything(),
        );
        expect(addBulk.mock.lastCall?.[0].map((item) => item.data)).toEqual([
          expected,
          expected,
        ]);
        expect(capture).toHaveBeenCalledTimes(2);
      },
      { type: "http" },
    );
  });

  it("rejects a provider that omits identity before enqueueing", async () => {
    job.authorization.capture.mockReturnValueOnce({ "trace-id": "req1" });
    await expect(job.add(data)).rejects.toThrow("Missing identity headers");
    expect(add).not.toHaveBeenCalled();
  });

  it("keeps business fields named headers and payload separate from submission headers", async () => {
    const payload = { ...data, headers: { subject: "other" } };
    const submitted = await job.add(payload);
    expect(submitted.data.payload).toEqual(payload);
    expect(submitted.data.headers).toMatchObject(auth);
  });

  it("validates the serialized payload of every item before submission", async () => {
    const invalid = { ...data, toJSON: () => ({ ...data, id: "" }) };
    await expect(
      job.addBulk([{ payload: data }, { payload: invalid }]),
    ).rejects.toThrow(z.ZodError);
    expect(addBulk).not.toHaveBeenCalled();
  });

  it.each([
    [
      { type: "cron", value: "*/5 * * * *", timezone: "Asia/Shanghai" },
      { pattern: "*/5 * * * *", tz: "Asia/Shanghai" },
    ],
    [
      { type: "interval", value: "1000" },
      { every: 1000, tz: "UTC" },
    ],
  ] as const)(
    "maps a %o schedule to a recurring job with the original payload",
    async (rule, expected) => {
      await plain.schedule("reports", { ...rule, attempts: 4 }, data);
      expect(upsertJobScheduler).toHaveBeenCalledExactlyOnceWith(
        "reports",
        expected,
        {
          name: "report",
          data: {
            payload: data,
            headers: {
              language: RequestContext.getLanguage(),
              timezone: RequestContext.getTimezone(),
            },
          },
          opts: { priority: 3, attempts: 4 },
        },
      );
    },
  );

  it("blocks repeat submissions and duplicate IDs only for authorized jobs", async () => {
    const item = { payload: data, opts: { jobId: "same" } };
    const repeatOptions = { ...item.opts, repeat };
    await expect(job.add(data, repeatOptions)).rejects.toThrow("Cannot repeat");
    await expect(
      job.addBulk([{ payload: data, opts: { repeatJobKey: "key" } }]),
    ).rejects.toThrow("Cannot repeat");
    await expect(job.addBulk([item, item])).rejects.toThrow(
      "Duplicate authorized job ID",
    );
    await expect(
      job.schedule("daily", { type: "cron", value: "0 0 * * *" }, data),
    ).rejects.toThrow("Cannot schedule");
    expect(add).not.toHaveBeenCalled();
    expect(addBulk).not.toHaveBeenCalled();
    expect(upsertJobScheduler).not.toHaveBeenCalled();
    await plain.add(data, repeatOptions);
    await plain.addBulk([item, item]);
    expect(add).toHaveBeenCalledOnce();
    expect(addBulk).toHaveBeenCalledOnce();
  });
});
