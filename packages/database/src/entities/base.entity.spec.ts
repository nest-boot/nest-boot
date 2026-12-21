import { BaseEntity } from "./base.entity.js";

class Item extends BaseEntity {}

it("leaves identity to the creating manager even when read before persistence", () => {
  const item = new Item();
  expect(item.id).toBeUndefined();
  item.id = "Client-ID";
  expect(item.id).toBe("Client-ID");
});
