import type { GraphQLEnumOptions } from '@nest-boot/graphql';

export enum ProjectStatusType {
  BACKLOG = 'BACKLOG',
  PLANNED = 'PLANNED',
  STARTED = 'STARTED',
  COMPLETED = 'COMPLETED',
  CANCELED = 'CANCELED',
}

/** GraphQL documentation for ProjectStatusType. */
export const projectStatusTypeEnum = {
  type: ProjectStatusType,
  name: 'ProjectStatusType',
  description: 'The lifecycle category of a project status.',
  valuesMap: {
    BACKLOG: { description: 'Work being considered for future planning.' },
    PLANNED: { description: 'Work planned but not yet started.' },
    STARTED: { description: 'Work in progress.' },
    COMPLETED: { description: 'Work that has been finished.' },
    CANCELED: { description: 'Work that will not be completed.' },
  },
} satisfies GraphQLEnumOptions;
