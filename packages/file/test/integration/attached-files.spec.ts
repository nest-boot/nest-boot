import type { Ref } from "@mikro-orm/core";
import { Entity, Unique } from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";
import { mixinWorkspace, Workspace, WorkspaceManyToOne } from "@nest-boot/auth";
import {
  BaseEntity,
  generatePositions,
  mixinPosition,
} from "@nest-boot/database";
import * as fc from "fast-check";

import {
  createFileMapping,
  File,
  FileStatus,
  FileUsage,
  mixinWorkspaceFile,
  WorkspaceFile,
} from "../../src/index.js";

@Entity()
class Product extends mixinWorkspace(BaseEntity) {}

@Entity()
@Unique({ properties: ["product"] })
class ProductCover extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => Product, { deleteRule: "cascade" })
  product!: Ref<Product>;
}

@Entity()
@Unique({ properties: ["product", "file"] })
class ProductImage extends mixinPosition(mixinWorkspaceFile(BaseEntity)) {
  @WorkspaceManyToOne(() => Product, { deleteRule: "cascade" })
  product!: Ref<Product>;
}

let orm: MikroORM;

beforeAll(async () => {
  orm = await MikroORM.init({
    dbName: "memory://",
    ...createFileMapping([ProductCover, ProductImage], { user: false }),
  });
  const em = orm.em.fork();
  await em.execute("create role authenticated nologin");
  await em.execute("create role anonymous nologin");
  await orm.schema.create();
  expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe("");
});

afterAll(async () => {
  await orm.close(true);
});

it("uses one BaseEntity key per link and stores position only for collections", async () => {
  const rows = await orm.em.fork()
    .execute(`select table_name, array_agg(column_name::text order by column_name) as columns
    from information_schema.columns
    where table_schema = 'public' and table_name in ('product_cover','product_image','file_reference')
    group by table_name order by table_name`);
  expect(rows).toEqual([
    {
      table_name: "product_cover",
      columns: [
        "created_at",
        "file_id",
        "id",
        "product_id",
        "updated_at",
        "workspace_id",
      ],
    },
    {
      table_name: "product_image",
      columns: [
        "created_at",
        "file_id",
        "id",
        "position",
        "product_id",
        "updated_at",
        "workspace_id",
      ],
    },
  ]);
});

/**
 * @returns A product, three ready files and readers using fresh identity maps.
 */
function catalog() {
  const em = orm.em.fork();
  const workspace = em.create(Workspace, { name: "Catalog" });
  const product = em.create(Product, { workspace });
  const files = ["A", "B", "C"].map((filename) =>
    em.create(WorkspaceFile, {
      workspace,
      filename,
      status: FileStatus.READY,
    }),
  );
  const readImages = () =>
    em
      .fork()
      .find(
        ProductImage,
        { product: { id: product.id } },
        { orderBy: { position: "asc" }, populate: ["file"] },
      );
  const readCover = () =>
    em
      .fork()
      .findOne(
        ProductCover,
        { product: { id: product.id } },
        { populate: ["file"] },
      );
  return { em, workspace, product, files, readImages, readCover };
}

it("lets the business schema enforce a single cover and a same-workspace product", async () => {
  const {
    em,
    workspace,
    product,
    files: [a, b],
    readCover,
  } = catalog();
  const other = em.create(WorkspaceFile, {
    workspace: em.create(Workspace, { name: "Other" }),
    filename: "Foreign",
    status: FileStatus.READY,
  });
  const cover = em.create(ProductCover, { workspace, product, file: a });
  await em.flush();
  const add = (file: WorkspaceFile) =>
    em.fork().transactional((tx) => {
      tx.create(ProductCover, {
        workspace: workspace.id,
        product: product.id,
        file: file.id,
      });
    });
  await expect(add(b)).rejects.toMatchObject({ code: "23505" });
  await em.remove(cover).flush();
  await expect(add(other)).rejects.toMatchObject({ code: "23503" });
  expect(await readCover()).toBeNull();
  expect(await em.count(File, { workspace: workspace.id })).toBe(3);
});

it("counts links across business tables for arbitrary ordered collections and cascades", async () => {
  const index = fc.integer({ min: 0, max: 2 });
  await fc.assert(
    fc.property(
      fc.option(index),
      fc.uniqueArray(index),
      async (cover, images) => {
        const { em, workspace, product, files, readCover, readImages } =
          catalog();
        if (cover !== null) {
          em.create(ProductCover, { workspace, product, file: files[cover] });
        }
        const positions = generatePositions(
          undefined,
          undefined,
          images.length,
        );
        images.forEach((i, n) =>
          em.create(ProductImage, {
            workspace,
            product,
            file: files[i],
            position: positions[n],
          }),
        );
        await em.flush();
        expect((await readCover())?.file.id).toBe(
          cover === null ? undefined : files[cover].id,
        );
        expect((await readImages()).map((row) => row.file.id)).toEqual(
          images.map((i) => files[i].id),
        );
        const where = { fileId: { $in: files.map((file) => file.id) } };
        const rows = await em.find(FileUsage, where);
        const counts = new Map(
          rows.map((row) => [row.fileId, row.referenceCount]),
        );
        const used = await em
          .fork()
          .find(File, { workspace: workspace.id, isUsed: true });
        for (const [i, file] of files.entries()) {
          const count = Number(cover === i) + Number(images.includes(i));
          expect(counts.get(file.id) ?? 0).toBe(count);
          expect(used.some((row) => row.id === file.id)).toBe(count > 0);
        }
        await em.nativeDelete(Product, product.id);
        expect(await em.find(FileUsage, where)).toEqual([]);
        expect(await em.count(File, { workspace: workspace.id })).toBe(3);
      },
    ),
    { numRuns: 28 },
  );
});
