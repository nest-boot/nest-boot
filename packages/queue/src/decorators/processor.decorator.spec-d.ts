import { z } from "zod";

import {
  BaseJob,
  BaseQueue,
  Job,
  JobExecution,
  Processor,
  Queue,
} from "../index.js";

@Queue()
class FileQueue extends BaseQueue {}
@Job(FileQueue)
class ImportFileJob extends BaseJob {
  readonly dataSchema = z.object({ id: z.string() });
  readonly resultSchema = z.number();
}
it("checks names, producer payloads and the processor signature", () => {
  // @ts-expect-error Names must be kebab-case literals.
  Queue("fileUploads");
  // @ts-expect-error Job names must be kebab-case literals.
  Job(FileQueue, "import_file");
  const dynamicName: string = process.env.JOB_NAME ?? "file";
  // @ts-expect-error An arbitrary string cannot establish a stable identifier.
  Job(FileQueue, dynamicName);
  const job = new ImportFileJob();
  type SubmissionMethod = "add" | "addBulk" | "upsertJobScheduler";
  expectTypeOf<Extract<keyof FileQueue, SubmissionMethod>>().toBeNever();
  expectTypeOf<Extract<keyof typeof job.queue, SubmissionMethod>>().toBeNever();
  expectTypeOf<
    Extract<keyof ImportFileJob, SubmissionMethod>
  >().toEqualTypeOf<SubmissionMethod>();
  // @ts-expect-error id is required by the producer schema.
  void job.add({});
  expectTypeOf<
    JobExecution<typeof ImportFileJob>["returnvalue"]
  >().toEqualTypeOf<number>();
  type Execution = JobExecution<typeof ImportFileJob>;
  const decorate = Processor(ImportFileJob);
  class Valid {
    async process(_job: Execution, _token?: string, _signal?: AbortSignal) {
      return await Promise.resolve(1);
    }
  }
  decorate(Valid);
  class Missing {}
  // @ts-expect-error A processor must implement process.
  decorate(Missing);
  class WrongResult {
    async process(_job: Execution) {
      return await Promise.resolve("invalid");
    }
  }
  // @ts-expect-error The result schema requires a number.
  decorate(WrongResult);
  class UncheckedResult {
    async process(_job: Execution): Promise<any> {
      return await Promise.resolve(1);
    }
  }
  // @ts-expect-error An unchecked result bypasses the schema contract.
  decorate(UncheckedResult);
  class UncheckedInput {
    async process(_job: any) {
      return await Promise.resolve(1);
    }
  }
  // @ts-expect-error The execution cannot be any.
  decorate(UncheckedInput);
  class RequiredToken {
    async process(_job: Execution, _token: string) {
      return await Promise.resolve(1);
    }
  }
  // @ts-expect-error The worker may omit the token.
  decorate(RequiredToken);
  class WrongSignal {
    async process(_job: Execution, _token?: string, _signal?: Date) {
      return await Promise.resolve(1);
    }
  }
  // @ts-expect-error The signal must accept AbortSignal.
  decorate(WrongSignal);
  class ExtraArgument {
    async process(
      _job: Execution,
      _token: string | undefined,
      _signal: AbortSignal | undefined,
      _extra: string,
    ) {
      return await Promise.resolve(1);
    }
  }
  // @ts-expect-error The worker supplies at most three arguments.
  decorate(ExtraArgument);
});
