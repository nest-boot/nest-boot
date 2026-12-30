import type { ScheduleRegistry } from "../schedule.registry.js";
import { RunScheduleProcessor } from "./run-schedule.processor.js";

describe("RunScheduleProcessor", () => {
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
    const processor = new RunScheduleProcessor(registry);

    await processor.process({
      name: "run",
      payload: { name: "Tasks.run" },
    } as never);

    expect(get).toHaveBeenCalledWith("Tasks.run");
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("rejects jobs with no registered handler", async () => {
    const { get, registry } = createRegistry();
    const processor = new RunScheduleProcessor(registry);

    await expect(
      processor.process({
        name: "run",
        payload: { name: "Missing.run" },
      } as never),
    ).rejects.toThrow('No schedule handler for job "Missing.run"');

    expect(get).toHaveBeenCalledWith("Missing.run");
  });
});
