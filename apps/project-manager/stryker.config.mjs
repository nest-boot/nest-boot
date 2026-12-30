import { mutationSuite } from '../../stryker.config.mjs';

export default {
  ...mutationSuite(
    [
      'src/app/file-markdown/utils/plan-markdown-links.util.ts',
      'src/app/issue-status/utils/assigned-cycle.util.ts',
      'src/app/issue/utils/cycle-end-instant.util.ts',
      'src/app/issue/utils/nearest-estimate.util.ts',
      'src/app/issue/utils/select-issue-suggestions.util.ts',
      'src/app/issue/utils/next-cycle-name.util.ts',
      'src/app/project/services/project-member.service.ts',
    ],
    [
      'src/app/file-markdown/utils/plan-markdown-links.util.spec.ts',
      'src/app/issue-status/utils/assigned-cycle.util.spec.ts',
      'src/app/issue/utils/cycle-end-instant.util.spec.ts',
      'src/app/issue/utils/nearest-estimate.util.spec.ts',
      'src/app/issue/utils/select-issue-suggestions.util.spec.ts',
      'src/app/issue/utils/next-cycle-name.util.spec.ts',
      'src/app/project/services/project-member.service.spec.ts',
    ],
  ),
  vitest: { configFile: 'vitest.server.config.ts' },
};
