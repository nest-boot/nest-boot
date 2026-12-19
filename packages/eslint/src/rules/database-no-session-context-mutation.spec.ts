import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./database-no-session-context-mutation.js";

const tester = new RuleTester({
  languageOptions: {
    parserOptions: {
      projectService: {
        allowDefaultProject: ["*.ts*"],
        defaultProject: "tsconfig.json",
      },
      tsconfigRootDir: path.resolve(import.meta.dirname, "../.."),
    },
  },
});

tester.run("database-no-session-context-mutation", rule, {
  valid: [
    `
      import type { EntityManager } from "@mikro-orm/core";
      declare const em: EntityManager;
      const current = em.getSessionContext();
      em.fork({ session: { role: "anonymous" } });
    `,
    `
      class EntityManager {
        setSessionContext() {}
        clearSessionContext() {}
      }
      const em = new EntityManager();
      em.setSessionContext();
      em.clearSessionContext();
    `,
    "declare const em: any; em.clearSessionContext();",
  ],
  invalid: [
    {
      code: `
        import type { EntityManager as Manager } from "@mikro-orm/core";
        class Service {
          constructor(private readonly em: Manager) {}
          change() { this.em.setSessionContext({ role: "authenticated" }); }
        }
      `,
      errors: [
        { messageId: "mutation", data: { method: "setSessionContext" } },
      ],
    },
    {
      code: `
        import type { MikroORM } from "@mikro-orm/postgresql";
        declare const orm: MikroORM;
        orm.em.fork().clearSessionContext();
      `,
      errors: [
        { messageId: "mutation", data: { method: "clearSessionContext" } },
      ],
    },
    {
      code: `
        import type { SqlEntityManager } from "@mikro-orm/sql";
        declare const em: SqlEntityManager | undefined;
        em?.["setSessionContext"]({ role: "anonymous" });
      `,
      errors: [
        { messageId: "mutation", data: { method: "setSessionContext" } },
      ],
    },
  ],
});

new RuleTester().run(
  "database-no-session-context-mutation without type information",
  rule,
  {
    valid: ["em.setSessionContext({ role: 'anonymous' });"],
    invalid: [],
  },
);
