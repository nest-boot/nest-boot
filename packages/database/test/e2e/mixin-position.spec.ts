import { defineEntity, p } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";

import { generatePositions, mixinPosition } from "../../src/index.js";

it("persists generated positions on a composed entity in ASCII order", async () => {
  const base = defineEntity({
    name: "PositionProbeBase",
    abstract: true,
    properties: { label: p.text() },
  });
  base.setClass(base.class);
  const item = defineEntity({
    name: "PositionProbe",
    extends: mixinPosition(base.class),
    properties: { id: p.integer().primary() },
  });

  const orm = await MikroORM.init({ dbName: "memory://", entities: [item] });
  try {
    await orm.schema.create();
    const em = orm.em.fork();
    const positions = generatePositions(undefined, undefined, 3);
    await em.insertMany(item, [
      { id: 1, label: "Last", position: positions[2] },
      { id: 2, label: "First", position: positions[0] },
      { id: 3, label: "Middle", position: positions[1] },
    ]);
    const rows = await em.find(item, {}, { orderBy: { position: "asc" } });
    expect(rows.map(({ position }) => position)).toEqual(positions);
    expect(rows.map(({ label }) => label)).toEqual(["First", "Middle", "Last"]);
    await expect(
      em.insert(item, { id: 4, label: "Invalid", position: " P" }),
    ).rejects.toThrow(/position_probe_position_check/);
  } finally {
    await orm.close(true);
  }
});
