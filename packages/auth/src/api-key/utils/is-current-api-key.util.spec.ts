import { RequestContext } from "@nest-boot/request-context";

import { stageIdentity } from "../../../test/fixtures/auth-context.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import { isCurrentApiKey } from "./is-current-api-key.util.js";

it("identifies a current key by kind and id across different prototypes", async () => {
  const key = persistedEntity(new UserApiKey());
  const other = Object.assign(new WorkspaceApiKey(), { id: key.id });
  await RequestContext.run(
    () => {
      expect(isCurrentApiKey(key)).toBe(false);
      stageIdentity({ apiKey: key });
      expect(isCurrentApiKey(other)).toBe(false);
      expect(isCurrentApiKey(persistedEntity(new UserApiKey()))).toBe(false);
      expect(isCurrentApiKey({ id: key.id, kind: key.kind })).toBe(true);
    },
    { type: "test" },
  );
});
