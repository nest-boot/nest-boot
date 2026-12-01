import { defineEntity, p } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";

import {
  BaseEntity,
  generatePositions,
  mixinPosition,
} from "../../src/index.js";

it("persists generated positions on a composed entity in ASCII order", async () => {
  const base = defineEntity({
    name: "PositionProbeBase",
    abstract: true,
    extends: BaseEntity,
    properties: { label: p.text() },
  });
  base.setClass(base.class);
  const item = defineEntity({
    name: "PositionProbe",
    extends: mixinPosition(base.class),
    properties: {},
  });

  const orm = await MikroORM.init({ dbName: "memory://", entities: [item] });
  try {
    await orm.schema.create();
    const em = orm.em.fork();
    const positions = generatePositions(undefined, undefined, 3);
    em.create(item, { label: "Last", position: positions[2] });
    em.create(item, { label: "First", position: positions[0] });
    em.create(item, { label: "Middle", position: positions[1] });
    await em.flush();

    const rows = await em.find(item, {}, { orderBy: { position: "asc" } });
    expect(rows.map(({ position }) => position)).toEqual(positions);
    expect(rows.map(({ label }) => label)).toEqual(["First", "Middle", "Last"]);

    const invalidEm = orm.em.fork();
    invalidEm.create(item, { label: "Invalid", position: " P" });
    await expect(invalidEm.flush()).rejects.toThrow(
      /position_probe_position_check/,
    );
  } finally {
    await orm.close(true);
  }
});
