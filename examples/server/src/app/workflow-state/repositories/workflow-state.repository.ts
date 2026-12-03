import { EntityRepository, Repository } from '@nest-boot/database';

import { WorkflowState } from '../entities/workflow-state.entity.js';

@Repository(WorkflowState)
export class WorkflowStateRepository extends EntityRepository<WorkflowState> {}
