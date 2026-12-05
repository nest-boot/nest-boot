import type { ScheduleRegistry } from "../schedule.registry.js";
import { ScheduleProcessor } from "./schedule.processor.js";

describe("ScheduleProcessor", () => {
  const createRegistry = (entry?: ReturnType<ScheduleRegistry["get"]>) => {
    const get = vi.fn(() => entry);

    return {
      get,
      registry: {
        get,
      } as unknown as ScheduleRegistry,
    };
  };

  it("invokes the registered schedule handler for the job name", async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const { get, registry } = createRegistry({
      handler,
      options: {
        type: "cron",
        value: "* * * * *",
      },
    });
    const processor = new ScheduleProcessor(registry);

    await processor.processRun({
      name: "run",
      data: { name: "Tasks.run" },
    } as never);

    expect(get).toHaveBeenCalledWith("Tasks.run");
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("rejects jobs with no registered handler", async () => {
    const { get, registry } = createRegistry();
    const processor = new ScheduleProcessor(registry);

    await expect(
      processor.processRun({
        name: "run",
        data: { name: "Missing.run" },
      } as never),
    ).rejects.toThrow('No schedule handler for job "Missing.run"');

    expect(get).toHaveBeenCalledWith("Missing.run");
  });

  it.each([undefined, 4])(
    "uses configured or default worker concurrency (%s)",
    (concurrency) => {
      const processor = new ScheduleProcessor(
        createRegistry().registry,
        concurrency === undefined ? undefined : { concurrency },
      );
      expect(processor.workerOptions.concurrency).toBe(concurrency ?? 1);
    },
  );
});
