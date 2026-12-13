/** Application entry roles and their containing directories. */
export const entryDirectories = {
  controller: "controllers",
  resolver: "resolvers",
  processor: "processors",
  command: "commands",
  scheduler: "schedulers",
};

export const entryRoles = new Set(Object.keys(entryDirectories));
export const entryFiles = `**/*.{${[...entryRoles].join(",")}}.ts`;

/** Queue declarations and typed job producers. */
export const queueDirectories = { queue: "queues", job: "jobs" };

/** Nest Boot Mastra providers and their containing directories. */
export const mastraDirectories = {
  workflow: "workflows",
  step: "steps",
  agent: "agents",
  tool: "tools",
};

export const mastraRoles = new Set(Object.keys(mastraDirectories));
export const mastraFiles = `**/*.{${[...mastraRoles].join(",")}}.ts`;
