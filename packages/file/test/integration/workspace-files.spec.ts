import { MikroORM } from "@mikro-orm/pglite";
import { AuthAbility, AuthContext, User, Workspace } from "@nest-boot/auth";
import { RequestContext } from "@nest-boot/request-context";

import {
  createFileMapping,
  File,
  FileReference,
  FileService,
  FileStatus,
  FileStorageService,
  ManagedFileService,
} from "../../src/index.js";
import {
  DELETE_FILE_OBJECT,
  PREPARE_FILE_UPLOAD,
} from "../../src/storage.constants.js";
import { FileResolver } from "../../src/workspace/resolvers/file.resolver.js";

it("checks conditional create permissions against the inspected file before reserving or copying it", async () => {
  const mapping = createFileMapping();
  const orm = await MikroORM.init({ dbName: "memory://", ...mapping });
  try {
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const workspace = em.create(Workspace, { name: "Documents" });
    await em.flush();
    const storage = new FileStorageService({ bucket: "test" });
    const managed = new ManagedFileService(storage, { File, FileReference });
    const service = new FileService(
      em,
      new AuthContext(em, {}),
      storage,
      managed,
    );
    const copy = vi.fn(() => Promise.resolve());
    const upload = {
      id: "019b7cd3-9dad-71d1-80b4-00c04fd430c8",
      key: "files/2026/12/01/019b7cd3-9dad-71d1-80b4-00c04fd430c8.txt",
      size: 5,
      contentType: "text/plain",
      copy,
    };
    vi.spyOn(storage, PREPARE_FILE_UPLOAD)
      .mockResolvedValueOnce(upload)
      .mockResolvedValueOnce(upload);
    await RequestContext.run(new RequestContext({ type: "test" }), async () => {
      RequestContext.set(User, new User());
      RequestContext.set(
        AuthAbility,
        new AuthAbility([
          {
            action: "create",
            subject: File,
            conditions: { mimeType: "image/png" },
          },
        ]),
      );
      const input = { originalSource: "https://example.com/notes.txt" };
      await expect(service.create(workspace, input)).rejects.toThrow(
        "not allowed",
      );
      expect(copy).not.toHaveBeenCalled();
      expect(await em.count(File, {}, { filters: false })).toBe(0);
      RequestContext.set(
        AuthAbility,
        new AuthAbility([
          {
            action: "create",
            subject: File,
            conditions: { mimeType: "text/plain", status: FileStatus.READY },
          },
        ]),
      );
      expect((await service.create(workspace, input)).status).toBe(
        FileStatus.READY,
      );
      expect(copy).toHaveBeenCalledOnce();
    });
  } finally {
    await orm.close();
  }
});

it("isolates file queries, edits and signed links across workspaces until retention deletes the object", async () => {
  const orm = await MikroORM.init({
    dbName: "memory://",
    ...createFileMapping(),
  });
  try {
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const workspace = em.create(Workspace, { name: "Images" });
    const other = em.create(Workspace, { name: "Notes" });
    const file = em.create(File, {
      workspace,
      filename: "image.png",
      storageKey: "files/image.png",
      size: 10,
      mimeType: "image/png",
      status: FileStatus.READY,
    });
    await em.flush();
    const storage = new FileStorageService({ bucket: "test" });
    const sign = vi
      .spyOn(storage, "createFileDownloadUrl")
      .mockResolvedValue("/signed");
    const remove = vi.spyOn(storage, DELETE_FILE_OBJECT).mockResolvedValue();
    const managed = new ManagedFileService(storage, { File, FileReference });
    const files = new FileService(
      em,
      new AuthContext(em, {}),
      storage,
      managed,
    );
    const resolver = new FileResolver(files);
    await RequestContext.run(new RequestContext({ type: "test" }), async () => {
      const user = new User();
      RequestContext.set(User, user);
      RequestContext.set(
        AuthAbility,
        new AuthAbility([{ action: "manage", subject: File }]),
      );
      const args = { first: 5, used: false };
      expect(
        (await resolver.files(workspace, args)).edges.map(
          ({ node }) => node.id,
        ),
      ).toEqual([file.id]);
      expect((await resolver.files(other, args)).edges).toEqual([]);
      expect(await resolver.file(other, file.id)).toBeNull();
      expect((await resolver.file(workspace, file.id))?.id).toBe(file.id);
      await expect(
        resolver.updateFile(other, file.id, { filename: "new.png" }),
      ).rejects.toThrow("File not found");
      expect(
        (await resolver.updateFile(workspace, file.id, { filename: "new.png" }))
          .filename,
      ).toBe("new.png");
      expect(await resolver.createdBy(file, workspace, null)).toBeNull();
      expect(await resolver.lastModifiedBy(file, workspace, null)).toBeNull();
      await expect(resolver.url(file, other)).rejects.toThrow("File not found");
      expect(sign).not.toHaveBeenCalled();
      expect(await resolver.url(file, workspace)).toBe(
        `/signed#file=${file.id}`,
      );
      expect(sign).toHaveBeenCalledWith(file.storageKey, {
        subject: `user:${user.id}`,
      });
      expect(await files.findAttachments(other.id, [file.id])).toEqual([]);
      expect(
        (await files.findAttachments(workspace.id, [file.id])).map(
          ({ id }) => id,
        ),
      ).toEqual([file.id]);
      expect(await resolver.deleteFile(workspace, file.id)).toBe(file.id);
      expect(await resolver.file(workspace, file.id)).toBeNull();
      expect(remove).not.toHaveBeenCalled();
      await managed.purgeDeletedFiles(em);
      expect(remove).toHaveBeenCalledExactlyOnceWith(file.storageKey);
      expect(await em.count(File, {}, { filters: false })).toBe(0);
    });
  } finally {
    await orm.close();
  }
});
