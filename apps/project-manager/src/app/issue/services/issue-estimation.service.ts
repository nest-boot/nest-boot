import { BadRequestException, Injectable } from '@nestjs/common';

import { WorkspaceSettingsRepository } from '../repositories/workspace-settings.repository.js';
import { nearestEstimate } from '../utils/nearest-estimate.util.js';

@Injectable()
export class IssueEstimationService {
  constructor(
    private readonly workspaceSettingsRepository: WorkspaceSettingsRepository,
  ) {}

  async normalize(
    workspace: string,
    input: number | null | undefined,
    stored: number | null = null,
  ) {
    const value = input === undefined ? stored : input;
    if (value === null) {
      return null;
    }
    const settings = await this.workspaceSettingsRepository.findOne({
      workspace,
    });
    // A stored zero is rounded to the new minimum when zero is disabled.
    if (input === 0 && !settings?.issueEstimationAllowZero) {
      throw new BadRequestException('Zero-point estimates are disabled');
    }
    return nearestEstimate(value, settings?.issueEstimationScale ?? []);
  }
}
