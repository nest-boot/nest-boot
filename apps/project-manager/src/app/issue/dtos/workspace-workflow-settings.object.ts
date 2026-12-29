import { Field, ObjectType } from '@nest-boot/graphql';

@ObjectType({
  description: 'Cycle and triage rules for this workspace.',
})
export class WorkspaceWorkflowSettings {
  @Field(() => Boolean, {
    description: 'Whether the workspace schedules recurring cycles.',
  })
  cyclesEnabled!: boolean;

  @Field(() => Boolean, {
    description:
      'Route integration reports without a status or cycle to triage.',
  })
  triageEnabled!: boolean;

  @Field(() => Boolean, {
    description: 'Require a priority when accepting an issue from triage.',
  })
  triageRequirePriority!: boolean;
}
