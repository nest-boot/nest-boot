import { PreAuthorize } from '@nest-boot/auth';
import { Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { HistoryResolver } from '@/app/common/resolvers/history.resolver.js';

import { Project } from '../entities/project.entity.js';
import { ProjectHistory } from '../entities/project-history.entity.js';

@Resolver(() => ProjectHistory)
export class ProjectHistoryResolver extends HistoryResolver {
  @PreAuthorize('read', Project)
  @ResolveField(() => Project, {
    description: 'The current project that this snapshot belongs to.',
  })
  async project(@Parent() snapshot: ProjectHistory) {
    return await snapshot.source.loadOrFail({ dataloader: true });
  }
}
