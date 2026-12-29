import { Field, ObjectType } from '@nest-boot/graphql';
import { JobEntity } from '@nest-boot/job-history';

@ObjectType('BulkMutationPayload', {
  description: 'The background operation created for a selection.',
})
export class BulkMutationPayload {
  @Field(() => JobEntity, { description: 'The submitted bulk job.' })
  job!: JobEntity;
}
