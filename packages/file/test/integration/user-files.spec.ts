import { randomUUID } from "node:crypto";

import { MikroORM } from "@mikro-orm/pglite";
import { AuthAbility, User, UserService, Workspace } from "@nest-boot/auth";
import { RequestContext } from "@nest-boot/request-context";

import {
  createFileMapping,
  File,
  FileService,
  FileStatus,
  UserFile,
  UserFileResolver,
  UserFileService,
  UserFilesResolver,
  WorkspaceFile,
  WorkspaceFileService,
} from "../../src/index.js";
import { ImportFileJob } from "../../src/jobs/import-file.job.js";
import { FileRetentionScheduler } from "../../src/schedulers/file-retention.scheduler.js";
import { FileLifecycleService } from "../../src/services/file-lifecycle.service.js";
import { FileLinkService } from "../../src/services/file-link.service.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";
import { testRepositories } from "../fixtures/repositories.fixture.js";

it("isolates user files from other users and from workspace files even when both session variables are set", async () => {
  const fileReads: string[] = [];
  const orm = await MikroORM.init({
    onQuery(sql) {
      if (/^select .* from "file" /i.test(sql)) {
        fileReads.push(sql);
      }
      return sql;
    },
    dbName: "memory://",
    ...createFileMapping(),
  });
  try {
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const alice = em.create(User, {
      name: "Alice",
      email: "alice@example.test",
      emailVerified: true,
    });
    const bob = em.create(User, {
      name: "Bob",
      email: "bob@example.test",
      emailVerified: true,
    });
    const workspace = em.create(Workspace, { name: "Shared" });
    const aliceFile = em.create(UserFile, {
      user: alice,
      filename: "avatar.png",
      storageKey: "files/avatar.png",
      size: 10,
      mimeType: "image/png",
      status: FileStatus.READY,
    });
    const bobFile = em.create(UserFile, {
      user: bob,
      filename: "bob.png",
      storageKey: "files/bob.png",
      size: 10,
      mimeType: "image/png",
      status: FileStatus.READY,
    });
    const workspaceFile = em.create(WorkspaceFile, {
      workspace,
      filename: "team.png",
      storageKey: "files/team.png",
      size: 10,
      mimeType: "image/png",
      status: FileStatus.READY,
    });
    await em.flush();

    const storage = FileStorageService.fromOptions({ s3: { bucket: "test" } });
    const links = new FileLinkService(
      storage,
      {
        sign: vi.fn(),
        verify: vi.fn(),
      },
      {},
    );
    const sign = vi
      .spyOn(links, "createFileDownloadUrl")
      .mockResolvedValue("/signed-user");
    const remove = vi.spyOn(storage, "deleteObject").mockResolvedValue();
    const queue = Object.create(ImportFileJob.prototype) as ImportFileJob;
    vi.spyOn(queue, "enqueue").mockResolvedValue(undefined as never);
    const jobEm = orm.em.fork({ useContext: true });
    const imports = new FileLifecycleService(
      jobEm,
      testRepositories(jobEm).file,
      storage,
      queue,
    );

    await em.execute(
      "grant select, insert, update on all tables in schema public to authenticated",
    );
    const requestEm = em.fork({
      useContext: true,
      session: {
        role: "authenticated",
        variables: {
          "app.auth.user.id": alice.id,
          "app.auth.workspace.id": workspace.id,
        },
      },
    });
    const repositories = testRepositories(requestEm);
    const baseFiles = new FileService(
      repositories.file,
      links,
      imports,
      storage,
      requestEm,
    );
    const userFiles = new UserFileService(baseFiles, repositories.userFile);
    const workspaceFiles = new WorkspaceFileService(
      baseFiles,
      repositories.workspaceFile,
    );
    const userService = {
      getUser: vi.fn().mockResolvedValue(alice),
    } as unknown as UserService;
    const resolver = new UserFileResolver(userFiles, userService);
    const ownerResolver = new UserFilesResolver(userFiles);

    await RequestContext.run(
      async () => {
        RequestContext.set(
          AuthAbility,
          new AuthAbility([{ action: "manage", subject: UserFile }]),
        );
        await expect(ownerResolver.files(alice, { first: 5 })).rejects.toThrow(
          "An authenticated user is required",
        );
        await expect(
          userFiles.importUserFile({
            originalSource: "https://example.com/no-user.txt",
          }),
        ).rejects.toThrow("An authenticated user is required");
      },
      { type: "test" },
    );
    await expect(
      userFiles.uploadUserFile(alice, {
        filename: "",
        data: "note",
        contentType: "text/plain",
      }),
    ).rejects.toThrow("Invalid filename");
    vi.spyOn(storage, "prepareUpload").mockImplementation(async () => {
      const id = randomUUID();
      return {
        id,
        key: `files/2026/12/07/${id}.txt`,
        size: 4,
        contentType: "text/plain",
        copy: () => Promise.resolve(),
      };
    });
    const uploaded = await userFiles.uploadUserFile(alice, {
      filename: "Direct upload.txt",
      data: "note",
      contentType: "text/plain",
    });
    expect(uploaded.userId).toBe(alice.id);
    expect(uploaded.status).toBe(FileStatus.READY);
    await RequestContext.run(
      async () => {
        RequestContext.set(
          AuthAbility,
          new AuthAbility([{ action: "manage", subject: UserFile }]),
        );
        await expect(userFiles.signUserFileUrl(uploaded)).rejects.toThrow(
          "Unauthorized",
        );
      },
      { type: "test" },
    );

    await RequestContext.run(
      async () => {
        RequestContext.set(User, alice);
        // Grant manage on UserFile ONLY (not WorkspaceFile) to verify zero subject leakage.
        RequestContext.set(
          AuthAbility,
          new AuthAbility([{ action: "manage", subject: UserFile }]),
        );

        // UserFile permissions do NOT authorize WorkspaceFile operations!
        await expect(
          workspaceFiles.listWorkspaceFiles({ first: 5 }),
        ).rejects.toThrow("not allowed");

        const search = await ownerResolver.files(alice, {
          first: 10,
          query: "direct used:false",
        });
        expect(search.edges.map(({ node }) => node.id)).toEqual([uploaded.id]);
        fileReads.length = 0;
        const page = await ownerResolver.files(alice, {
          first: 10,
          query: "used:false",
        });
        expect(page.edges.map(({ node }) => node.id)).toEqual([
          uploaded.id,
          aliceFile.id,
        ]);

        const editing = page.edges[1].node;
        editing.filename = "draft.png";
        editing.storageKey = "files/local.png";
        const urls = await Promise.all(
          page.edges.map(({ node }) => resolver.url(node)),
        );
        expect(urls).toEqual([
          `/signed-user#file=${uploaded.id}`,
          `/signed-user#file=${aliceFile.id}`,
        ]);
        expect(fileReads).toHaveLength(2);
        expect(sign).toHaveBeenCalledWith(
          "files/avatar.png",
          expect.anything(),
        );
        expect(sign).not.toHaveBeenCalledWith(
          "files/local.png",
          expect.anything(),
        );
        await expect(
          Promise.all(page.edges.map(({ node }) => resolver.used(node))),
        ).resolves.toEqual([false, false]);
        expect(fileReads).toHaveLength(3);
        expect(editing.filename).toBe("draft.png");
        expect(editing.storageKey).toBe("files/local.png");
        requestEm.clear();
        sign.mockClear();
        await expect(
          Promise.all([
            userFiles.signUserFileUrl(bobFile.id),
            userFiles.signUserFileUrl(workspaceFile.id),
          ]),
        ).resolves.toEqual([null, null]);
        expect(sign).not.toHaveBeenCalled();

        await requestEm.transactional(async () => {
          const settled = await Promise.allSettled([
            userFiles.signUserFileUrl(aliceFile.id.toUpperCase()),
            userFiles.signUserFileUrl("not-a-uuid"),
          ]);
          expect(settled[0]).toEqual({
            status: "fulfilled",
            value: `/signed-user#file=${aliceFile.id}`,
          });
          expect(settled[1]).toMatchObject({
            status: "rejected",
            reason: { message: "Invalid file ID" },
          });
        });
        sign.mockClear();

        const missingKey = em.create(UserFile, {
          user: alice,
          filename: "missing.png",
          status: FileStatus.READY,
        });
        await em.flush();
        expect(await userFiles.signUserFileUrl(missingKey.id)).toBeNull();
        expect(sign).not.toHaveBeenCalled();

        const filtered = await userFiles.listUserFiles(
          { first: 10 },
          {
            kind: { $eq: "user" },
            id: { $in: [aliceFile.id, workspaceFile.id] },
          },
        );
        expect(filtered.edges.map(({ node }) => node.id)).toEqual([
          aliceFile.id,
        ]);

        // Cross-user parent access on User.files / User.file is rejected.
        await expect(ownerResolver.files(bob, { first: 10 })).rejects.toThrow(
          "another user",
        );
        await expect(ownerResolver.file(bob, aliceFile.id)).rejects.toThrow(
          "another user",
        );

        // Other user's file and workspace file are invisible through UserFileService.
        expect(await userFiles.getUserFile(bobFile.id)).toBeNull();
        expect(await userFiles.getUserFile(workspaceFile.id)).toBeNull();
        await expect(
          userFiles.updateUserFile(workspaceFile.id, {
            filename: "stolen.png",
          }),
        ).rejects.toThrow("File not found");
        await expect(
          userFiles.deleteUserFile(workspaceFile.id),
        ).rejects.toThrow("File not found");

        const imported = await userFiles.importUserFile({
          originalSource: "https://example.com/inline.txt",
        });
        expect(imported.status).toBe(FileStatus.READY);

        const queued = await resolver.createUserFile({
          originalSource: "https://example.com/queued.txt",
        });
        expect(queued.status).toBe(FileStatus.PENDING);
        expect(await resolver.url(queued)).toBeNull();

        const loaded = await ownerResolver.file(alice, aliceFile.id);
        expect(loaded?.id).toBe(aliceFile.id);
        if (!loaded) {
          throw new Error("Expected Alice's file");
        }
        expect(await resolver.user(loaded, alice)).toBe(alice);
        expect(await resolver.user(loaded, bob)).toBeNull();
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            { action: "manage", subject: UserFile },
            { action: "read", subject: User },
          ]),
        );
        expect(await resolver.user(loaded, bob)).toBe(alice);
        expect(userService.getUser).toHaveBeenCalledWith(alice.id);
        RequestContext.set(
          AuthAbility,
          new AuthAbility([{ action: "manage", subject: UserFile }]),
        );
        expect(await resolver.url(loaded)).toBe(
          `/signed-user#file=${aliceFile.id}`,
        );
        expect(sign).toHaveBeenCalledWith("files/avatar.png", {
          mimeType: "image/png",
          subject: `user:${alice.id}`,
        });

        // Authenticated SQL updates cannot re-parent a file between user and workspace scopes.
        await expect(
          requestEm.execute(
            "update file set user_id = null, workspace_id = ? where id = ?",
            [workspace.id, aliceFile.id],
          ),
        ).rejects.toThrow("File owner cannot be changed");
        await expect(
          requestEm.execute(
            "update file set workspace_id = null, user_id = ? where id = ?",
            [alice.id, workspaceFile.id],
          ),
        ).rejects.toThrow("File owner cannot be changed");

        const updated = await resolver.updateUserFile(aliceFile.id, {
          filename: "profile.png",
          alt: "Profile",
        });
        expect(updated).toMatchObject({
          id: aliceFile.id,
          filename: "profile.png",
          alt: "Profile",
        });

        expect(await resolver.deleteUserFile(aliceFile.id)).toBe(aliceFile.id);
        expect(await userFiles.deleteUserFile(uploaded.id)).toBe(uploaded.id);
        expect(await userFiles.deleteUserFile(imported.id)).toBe(imported.id);
        expect(await userFiles.deleteUserFile(queued.id)).toBe(queued.id);
        expect(await ownerResolver.file(alice, aliceFile.id)).toBeNull();
        await new FileRetentionScheduler(imports).purgeDeletedFiles();
        expect(remove).toHaveBeenCalledWith("files/avatar.png");
        expect(
          await em.count(File, { id: bobFile.id }, { filters: false }),
        ).toBe(1);
        expect(
          await em.count(File, { id: workspaceFile.id }, { filters: false }),
        ).toBe(1);
      },
      { type: "test" },
    );
  } finally {
    await orm.close();
  }
});
