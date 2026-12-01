#!/usr/bin/env node
import { runCli } from "./utils/run-cli.util.js";

try {
  await runCli();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
