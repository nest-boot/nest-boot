import { mutationSuite } from '../../stryker.config.mjs';

export default mutationSuite(
  ['src/app/file-markdown/utils/plan-markdown-links.util.ts'],
  ['src/app/file-markdown/utils/plan-markdown-links.util.spec.ts'],
);
