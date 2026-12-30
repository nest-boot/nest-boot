import {
  ApiKey,
  authorize,
  User,
  UserApiKey,
  type UserApiKeyBulkArgs,
  UserApiKeyConnection,
  UserApiKeyService,
} from '@nest-boot/auth';
import type { JobContext } from '@nest-boot/queue';
import { RequestContext } from '@nest-boot/request-context';
import { Injectable } from '@nestjs/common';

import { BulkService } from '@/app/common/services/bulk.service.js';

import { UserApiKeyBulkRevokeJob } from '../jobs/user-api-key-bulk-revoke.job.js';

@Injectable()
export class UserApiKeyBulkService {
  constructor(
    private readonly bulkService: BulkService,
    private readonly userApiKeyService: UserApiKeyService,
    private readonly userApiKeyBulkRevokeJob: UserApiKeyBulkRevokeJob,
  ) {}

  submit(args: UserApiKeyBulkArgs) {
    authorize('read', UserApiKey);
    authorize('write', UserApiKey);
    return this.bulkService.submit(this.userApiKeyBulkRevokeJob, args, {
      connection: UserApiKeyConnection,
    });
  }

  revokeKeys(job: JobContext<typeof UserApiKeyBulkRevokeJob>) {
    const user = RequestContext.getOrThrow(User);
    const currentKey = RequestContext.get(ApiKey);
    return this.bulkService.execute(job, UserApiKeyConnection, (criteria) => ({
      count: () => this.userApiKeyService.getUserApiKeyCount(user, criteria),
      page: (page) =>
        this.userApiKeyService.getUserApiKeyConnection(user, {
          ...criteria,
          ...page,
        }),
      eligible: (key) => key.id !== currentKey?.id && !key.revokedAt,
      apply: (id) => this.userApiKeyService.revokeUserApiKey(id),
    }));
  }
}
