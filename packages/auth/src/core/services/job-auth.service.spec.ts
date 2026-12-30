import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";

import { AuthAbility } from "../../common/auth.ability.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { User } from "../entities/user.entity.js";
import { JOB_SESSION, JobAuthService } from "./job-auth.service.js";

class Report {}

describe("workspace job authorization", () => {
  const service = new JobAuthService({} as never, {} as never, {} as never);
  it("captures only approved operations, never expanding a restricted credential", async () => {
    await RequestContext.run(
      () => {
        RequestContext.set(
          Workspace,
          Object.assign(new Workspace(), { id: "w1" }),
        );
        RequestContext.set(
          WorkspaceMember,
          Object.assign(new WorkspaceMember(), { id: "m1" }),
        );
        RequestContext.set(User, Object.assign(new User(), { id: "u1" }));
        RequestContext.set(
          AuthAbility,
          new AuthAbility([{ subject: Report, action: "read" }]),
        );
        const auth = service.capture([
          [Report, "read"],
          [Report, "delete", "optional"],
        ]);
        expect(auth).toEqual({
          userId: "u1",
          workspaceId: "w1",
          workspaceMemberId: "m1",
          permissions: [["Report", "read"]],
        });
        expect(() => service.capture([[Report, "delete"]])).toThrow(
          ForbiddenException,
        );
        const root = new RequestContext({ type: "queue" });
        expect(() => {
          service.restore(auth, [[Report, "delete"]], root);
        }).toThrow(UnauthorizedException);
        expect(root.get(JOB_SESSION)).toBeUndefined();
        service.restore(
          auth,
          [
            [Report, "read"],
            [Report, "delete", "optional"],
          ],
          root,
        );
        expect(root.get(JOB_SESSION)).toBeTypeOf("function");
      },
      { type: "http" },
    );
  });
  it("refuses missing identities and implicit forwarding from a worker", async () => {
    expect(() => service.capture([])).toThrow(ForbiddenException);
    await RequestContext.run(
      () => {
        expect(() => service.capture([])).toThrow(ForbiddenException);
      },
      { type: "queue" },
    );
    const root = new RequestContext({ type: "queue" });
    expect(() => {
      service.restore({ userId: "u1", permissions: [] }, [], root);
    }).toThrow(UnauthorizedException);
    expect(root.get(JOB_SESSION)).toBeUndefined();
  });
});
