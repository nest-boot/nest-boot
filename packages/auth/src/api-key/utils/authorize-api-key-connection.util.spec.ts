import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";
import * as fc from "fast-check";

import { AuthAbility } from "../../common/auth.ability.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import { authorizeApiKeyConnection } from "./authorize-api-key-connection.util.js";

const pageInfo = {
  hasNextPage: true,
  hasPreviousPage: false,
  startCursor: "first",
  endCursor: "last",
};

it("rejects the whole page for any denied record and preserves order and cursors otherwise", async () => {
  await RequestContext.run(
    async () => {
      RequestContext.set(
        AuthAbility,
        new AuthAbility([
          {
            action: "read",
            subject: UserApiKey,
            conditions: { revokedAt: null },
          },
        ]),
      );
      await fc.assert(
        fc.property(fc.array(fc.boolean(), { maxLength: 10 }), (revoked) => {
          const edges = revoked.map((denied, index) => ({
            cursor: String(index),
            node: Object.assign(new UserApiKey(), {
              id: String(index),
              key: "hash",
              revokedAt: denied ? new Date(0) : null,
            }),
          }));
          const read = () =>
            authorizeApiKeyConnection({ edges, pageInfo }, UserApiKey);
          if (revoked.includes(true)) {
            expect(read).toThrow(ForbiddenException);
          } else {
            const result = read();
            expect(result.pageInfo).toEqual(pageInfo);
            expect(
              result.edges.map(({ cursor, node }) => [cursor, node.id]),
            ).toEqual(revoked.map((_, i) => [String(i), String(i)]));
            for (const { node } of result.edges) {
              expect(node).toBeInstanceOf(UserApiKey);
              expect(node).not.toHaveProperty("key");
            }
          }
          expect(edges.map(({ node }) => node.key)).toEqual(
            revoked.map(() => "hash"),
          );
        }),
        { examples: [[[]], [[false, false]], [[false, true, false]]] },
      );
    },
    { type: "test" },
  );
});

it("rejects a foreign subtype even when the caller can read both scopes", async () => {
  await RequestContext.run(
    async () => {
      RequestContext.set(
        AuthAbility,
        new AuthAbility([{ action: "read", subject: "all" }]),
      );
      const wrongClass = new WorkspaceApiKey();
      const wrongKind = new UserApiKey();
      Object.assign(wrongClass, { kind: "user" });
      Object.assign(wrongKind, { kind: "workspace_member" });
      for (const node of [new WorkspaceApiKey(), wrongClass, wrongKind]) {
        const page = { edges: [{ cursor: "cursor", node }], pageInfo };
        expect(() => authorizeApiKeyConnection(page, UserApiKey)).toThrow(
          "Unexpected API key subtype",
        );
      }
    },
    { type: "test" },
  );
});

it("evaluates conditions on the loaded entity before projecting public metadata", async () => {
  await RequestContext.run(
    () => {
      RequestContext.set(
        AuthAbility,
        new AuthAbility([
          {
            action: "read",
            subject: UserApiKey,
            conditions: { visible: true },
          },
        ]),
      );
      const node = Object.assign(new UserApiKey(), { visible: true });
      const page = { edges: [{ cursor: "first", node }], pageInfo };
      const result = authorizeApiKeyConnection(page, UserApiKey);
      expect(result.edges[0].node).not.toHaveProperty("visible");
      node.visible = false;
      expect(() => authorizeApiKeyConnection(page, UserApiKey)).toThrow(
        ForbiddenException,
      );
    },
    { type: "test" },
  );
});
