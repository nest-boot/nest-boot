import {
  RequestContext,
  RequestContextMiddlewareManager,
} from "@nest-boot/request-context";
import { UnauthorizedException } from "@nestjs/common";
import { ModuleRef, REQUEST } from "@nestjs/core";
import { Test, type TestingModule } from "@nestjs/testing";
import { type Job, UnrecoverableError } from "bullmq";

import { protectJob } from "./protect-job.util.js";
import { registerJobAuthorization } from "./register-job-authorization.util.js";
import { runInQueueContext } from "./run-in-queue-context.util.js";
import { verifyJob } from "./verify-job.util.js";

const auth = { subject: "u1" };

const locale = { language: "fr", timezone: "+08:00" };
const business = { file: "report" };

/**
 * @param headers - Submission metadata to validate.
 * @returns A BullMQ job with a mock update method.
 */
function nativeJob(headers?: unknown) {
  const data = { payload: business, headers };
  return { id: "job-1", data, updateData: vi.fn() } as unknown as Job;
}

describe("worker context", () => {
  let module: TestingModule;
  let ref: ModuleRef;
  let manager: RequestContextMiddlewareManager;
  const restore = vi.fn();
  const prepareSession = vi.fn();
  const authorization = {
    capture: () => auth,
    select: (headers: Record<string, string>) =>
      headers.subject ? { subject: headers.subject } : undefined,
    prepareSession,
    restore,
  };
  const processJob = vi.fn();
  beforeEach(async () => {
    vi.resetAllMocks();
    module = await Test.createTestingModule({
      providers: [RequestContextMiddlewareManager],
    }).compile();
    ref = module.get(ModuleRef);
    manager = module.get(RequestContextMiddlewareManager);
  });
  afterEach(async () => {
    await module.close();
  });

  it("prepares the session before database setup and restores before downstream middleware", async () => {
    const order: string[] = [];
    manager.use("database", (_ctx, next) => {
      order.push("database");
      return next();
    });
    registerJobAuthorization(manager);
    manager.use(
      "consumer",
      (_ctx, next) => {
        order.push("consumer");
        return next();
      },
      { after: ["auth-job"] },
    );
    prepareSession.mockImplementation(() => {
      order.push("prepare");
    });
    restore.mockImplementation(async () => {
      await Promise.resolve();
      order.push("restore");
    });
    await runInQueueContext(
      ref,
      nativeJob({ ...locale, ...auth }),
      () => order.push("handler"),
      authorization,
    );
    expect(order).toEqual([
      "prepare",
      "database",
      "restore",
      "consumer",
      "handler",
    ]);
    order.length = 0;
    await runInQueueContext(ref, nativeJob(locale), () => order.push("plain"));
    expect(order).toEqual(["database", "consumer", "plain"]);
  });

  it("does not classify unrelated middleware errors as invalid credentials", async () => {
    const failure = new UnauthorizedException();
    registerJobAuthorization(manager);
    manager.use("database", () => {
      throw failure;
    });
    await expect(
      runInQueueContext(
        ref,
        nativeJob({ ...locale, ...auth }),
        processJob,
        authorization,
      ),
    ).rejects.toBe(failure);
    expect(restore).not.toHaveBeenCalled();
    expect(processJob).not.toHaveBeenCalled();
  });

  it("keeps history reads independent of worker context and restores the actor on every attempt", async () => {
    registerJobAuthorization(manager);
    const job = protectJob(
      nativeJob({ ...locale, ...auth, "trace-id": "req1" }),
      true,
    );
    const history = verifyJob(job, authorization).auth;
    expect(history).toEqual(auth);
    assert.isDefined(history);
    history.subject = "other";
    const run = () =>
      runInQueueContext(
        ref,
        job,
        (headers) => {
          expect(headers["trace-id"]).toBe("req1");
          expect(RequestContext.id).toBe(job.id);
          expect(RequestContext.current().type).toBe("queue");
          expect(RequestContext.get(REQUEST)).toMatchObject({ id: job.id });
          expect(RequestContext.getLanguage()).toBe(locale.language);
          expect(RequestContext.getTimezone()).toBe(locale.timezone);
          expect(job.data.payload).toEqual(business);
          return "done";
        },
        authorization,
      );
    await expect(run()).resolves.toBe("done");
    expect(restore).toHaveBeenCalledExactlyOnceWith(auth);
    restore.mockRejectedValueOnce(new UnauthorizedException());
    await expect(run()).rejects.toThrow(UnrecoverableError);
    await expect(job.updateData(job.data)).rejects.toThrow(UnrecoverableError);
  });

  it("preserves transient errors and handler exceptions after authentication", async () => {
    registerJobAuthorization(manager);
    const job = nativeJob({ ...locale, ...auth });
    const run = () => runInQueueContext(ref, job, processJob, authorization);
    const transient = new Error("connection lost");
    restore.mockRejectedValueOnce(transient);
    await expect(run()).rejects.toBe(transient);
    expect(processJob).not.toHaveBeenCalled();
    const failure = new UnauthorizedException();
    processJob.mockRejectedValueOnce(failure);
    await expect(run()).rejects.toBe(failure);
  });

  it.each(["queue-session", "auth-job"])(
    "refuses to run without %s middleware",
    async (name) => {
      registerJobAuthorization(manager);
      manager.use(name, (_ctx, next) => next());
      await expect(
        runInQueueContext(
          ref,
          nativeJob({ ...locale, ...auth }),
          processJob,
          authorization,
        ),
      ).rejects.toThrow(UnrecoverableError);
      expect(restore).not.toHaveBeenCalled();
      expect(processJob).not.toHaveBeenCalled();
    },
  );

  it("uses the runtime locale for a job carrying only custom metadata", async () => {
    const language = RequestContext.getLanguage();
    const timezone = RequestContext.getTimezone();
    await runInQueueContext(
      ref,
      nativeJob({ "trace-id": "req1" }),
      (headers) => {
        expect(headers).toEqual({ "trace-id": "req1" });
        expect(RequestContext.getLanguage()).toBe(language);
        expect(RequestContext.getTimezone()).toBe(timezone);
      },
    );
  });

  it("rejects mismatched envelopes before processing", async () => {
    registerJobAuthorization(manager);
    const protectedJob = nativeJob({ ...locale, ...auth });
    await expect(
      runInQueueContext(
        ref,
        protectedJob,
        processJob,
        undefined,
        (headers) => !!authorization.select(headers),
      ),
    ).rejects.toThrow(UnrecoverableError);
    protectedJob.id = undefined;
    await expect(
      runInQueueContext(ref, protectedJob, processJob, authorization),
    ).rejects.toThrow(UnrecoverableError);
    for (const job of [nativeJob(), nativeJob(locale)]) {
      await expect(
        runInQueueContext(ref, job, processJob, authorization),
      ).rejects.toThrow(UnrecoverableError);
    }
    await expect(
      runInQueueContext(ref, nativeJob(null), processJob),
    ).rejects.toThrow(UnrecoverableError);
    expect(processJob).not.toHaveBeenCalled();
  });

  it("retains submission headers when updating a plain job", async () => {
    const original = { ...locale, "trace-id": "req1" };
    const job = nativeJob(original);
    const update = job.updateData;
    const payload = { file: "new" };
    await protectJob(job).updateData({
      payload,
      headers: { ...locale, ...auth },
    });
    expect(update).toHaveBeenCalledExactlyOnceWith({
      payload,
      headers: original,
    });
  });
});
