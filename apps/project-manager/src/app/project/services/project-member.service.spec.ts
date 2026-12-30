import { subject } from '@casl/ability';
import { LockMode } from '@mikro-orm/core';
import {
  AuthAbility,
  Workspace,
  WorkspaceMember,
  WorkspaceMemberConnection,
  WorkspaceMemberConnectionArgs,
  WorkspaceMemberRepository,
  WorkspaceMemberStatus,
  WorkspaceMemberType,
} from '@nest-boot/auth';
import { RequestContext } from '@nest-boot/request-context';
import { ForbiddenException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import * as fc from 'fast-check';

import { Project } from '../entities/project.entity.js';
import { ProjectMemberService } from './project-member.service.js';

describe('project membership', () => {
  const workspace = Object.assign(new Workspace(), { id: 'w1' });
  const scope = { workspaceId: workspace.id, type: WorkspaceMemberType.USER };
  const readUsers = {
    action: 'read',
    subject: [WorkspaceMember, WorkspaceMember.name],
    conditions: scope,
  };
  const find = vi.fn();
  const getReference = vi.fn();
  let module: TestingModule;
  let service: ProjectMemberService;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      providers: [
        ProjectMemberService,
        {
          provide: WorkspaceMemberRepository,
          useValue: { find, getReference },
        },
      ],
    }).compile();
    service = module.get(ProjectMemberService);
  });
  afterAll(async () => {
    await module.close();
  });
  beforeEach(() => {
    vi.resetAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('requires user-member access in the selected workspace for exactly the inputs that change membership', async () => {
    const ids = fc.option(fc.array(fc.uuid(), { maxLength: 3 }), {
      nil: undefined,
      freq: 2,
    });
    await fc.assert(
      fc.property(
        fc.record({
          leaderId: fc.oneof(
            fc.constant(undefined),
            fc.constant(null),
            fc.uuid(),
          ),
          memberIdsToAdd: ids,
          memberIdsToRemove: ids,
        }),
        async (input) => {
          const changed =
            input.leaderId !== undefined ||
            [
              ...(input.memberIdsToAdd ?? []),
              ...(input.memberIdsToRemove ?? []),
            ].length > 0;
          await RequestContext.run(
            () => {
              RequestContext.set(AuthAbility, new AuthAbility([readUsers]));
              expect(service.authorizeChanges(workspace.id, input)).toBe(
                changed,
              );
              const other = () => service.authorizeChanges('other', input);
              if (changed) {
                expect(other).toThrow(ForbiddenException);
              } else {
                expect(other()).toBe(false);
              }
            },
            { type: 'http' },
          );
        },
      ),
    );
    expect(find).not.toHaveBeenCalled();
  });

  it('distinguishes clearing the leader from an omitted change under a service-account-only grant', async () => {
    await RequestContext.run(
      () => {
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            {
              ...readUsers,
              conditions: {
                ...scope,
                type: WorkspaceMemberType.SERVICE_ACCOUNT,
              },
            },
          ]),
        );
        expect(
          service.authorizeChanges(workspace.id, {
            memberIdsToAdd: [],
            memberIdsToRemove: [],
          }),
        ).toBe(false);
        expect(() =>
          service.authorizeChanges(workspace.id, { leaderId: null }),
        ).toThrow(ForbiddenException);
      },
      { type: 'queue' },
    );
  });

  const fixture = () => {
    const previous = { id: 'old' };
    const keep = { id: 'keep' };
    const members = {
      loadItems: vi.fn().mockResolvedValue([previous, keep]),
      add: vi.fn(),
      remove: vi.fn(),
    };
    const project = {
      workspace,
      leader: previous,
      members,
    } as unknown as Project;
    RequestContext.set(AuthAbility, new AuthAbility([readUsers]));
    return { project, members, previous };
  };

  it('locks unique active users and applies the new leader and removals together', async () => {
    await RequestContext.run(
      async () => {
        const { project, members, previous } = fixture();
        const users = ['member', 'lead'].map((id) =>
          subject('WorkspaceMember', { ...scope, id }),
        );
        find.mockResolvedValue(users);
        const leader = { id: 'lead' };
        getReference.mockReturnValue(leader);
        await service.apply(project, {
          leaderId: 'LEAD',
          memberIdsToAdd: ['Member', 'member'],
          memberIdsToRemove: ['OLD'],
        });
        expect(find).toHaveBeenCalledExactlyOnceWith(
          {
            workspace: workspace.id,
            id: { $in: ['member', 'lead'] },
            type: WorkspaceMemberType.USER,
            status: WorkspaceMemberStatus.ACTIVE,
          },
          { lockMode: LockMode.PESSIMISTIC_READ, orderBy: { id: 'asc' } },
        );
        expect(members.loadItems).toHaveBeenCalledWith({ ref: true });
        expect(members.remove).toHaveBeenCalledWith([previous]);
        expect(members.add).toHaveBeenCalledWith(users);
        expect(getReference).toHaveBeenCalledWith('lead', { wrapped: true });
        expect(project.leader).toBe(leader);
      },
      { type: 'queue' },
    );
  });

  it('checks current member access again before applying queued changes', async () => {
    await RequestContext.run(
      async () => {
        const { project, members, previous } = fixture();
        const change = { leaderId: 'next' };
        expect(service.authorizeChanges(workspace.id, change)).toBe(true);
        RequestContext.set(AuthAbility, new AuthAbility());
        await expect(service.apply(project, change)).rejects.toThrow(
          ForbiddenException,
        );
        expect(find).not.toHaveBeenCalled();
        expect(members.loadItems).not.toHaveBeenCalled();
        expect(project.leader).toBe(previous);
      },
      { type: 'queue' },
    );
  });

  it('leaves membership unchanged for unrelated project updates', async () => {
    await RequestContext.run(
      async () => {
        const { project, members, previous } = fixture();
        await service.apply(project, {});
        expect(project.leader).toBe(previous);
        expect(find).not.toHaveBeenCalled();
        expect(members.loadItems).not.toHaveBeenCalled();
      },
      { type: 'queue' },
    );
  });

  it('keeps the current leader when only the member list changes', async () => {
    await RequestContext.run(
      async () => {
        const { project, previous } = fixture();
        await service.apply(project, { memberIdsToRemove: ['keep'] });
        expect(project.leader).toBe(previous);
        expect(find).not.toHaveBeenCalled();
        expect(getReference).not.toHaveBeenCalled();
      },
      { type: 'queue' },
    );
  });

  it('clears the leader independently of removing their membership', async () => {
    await RequestContext.run(
      async () => {
        const { project, members, previous } = fixture();
        await service.apply(project, { leaderId: null });
        expect(project.leader).toBeNull();
        expect(members.loadItems).not.toHaveBeenCalled();
        await service.apply(project, { memberIdsToRemove: ['old'] });
        expect(members.remove).toHaveBeenCalledWith([previous]);
        expect(find).not.toHaveBeenCalled();
      },
      { type: 'queue' },
    );
  });

  it('rejects conflicting edits, missing users and users outside the grant before changing the project', async () => {
    await RequestContext.run(
      async () => {
        const { project, members, previous } = fixture();
        await expect(
          service.apply(project, { memberIdsToRemove: ['old'] }),
        ).rejects.toThrow('Clear or change the project leader');
        await expect(
          service.apply(project, {
            memberIdsToAdd: ['ADD'],
            memberIdsToRemove: ['add'],
          }),
        ).rejects.toThrow('cannot be added and removed');
        expect(find).not.toHaveBeenCalled();
        find
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([
            subject('WorkspaceMember', { ...scope, workspaceId: 'other' }),
          ]);
        await expect(
          service.apply(project, { memberIdsToAdd: ['missing'] }),
        ).rejects.toThrow('A member is unavailable');
        await expect(
          service.apply(project, { leaderId: 'other' }),
        ).rejects.toThrow(ForbiddenException);
        expect(members.loadItems).not.toHaveBeenCalled();
        expect(project.leader).toBe(previous);
      },
      { type: 'queue' },
    );
  });

  it('limits member reads to workspace users and authorizes the returned rows', async () => {
    await RequestContext.run(
      async () => {
        const { project } = fixture();
        RequestContext.set(
          AuthAbility,
          new AuthAbility([{ action: 'read', subject: Project }, readUsers]),
        );
        const args = new WorkspaceMemberConnectionArgs();
        const page = {
          edges: [{ node: subject('WorkspaceMember', { ...scope }) }],
        };
        const query = vi
          .spyOn(WorkspaceMemberConnection, 'findByParent')
          .mockResolvedValue(page);
        await expect(service.list(workspace, project, args)).resolves.toBe(
          page,
        );
        expect(query).toHaveBeenCalledWith(project, 'members', args, {
          where: { workspace: workspace.id, type: WorkspaceMemberType.USER },
        });
        page.edges[0].node.workspaceId = 'other';
        await expect(service.list(workspace, project, args)).rejects.toThrow(
          ForbiddenException,
        );
      },
      { type: 'http' },
    );
  });
});
