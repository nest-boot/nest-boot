# Skill evaluation and migration

## Compare behavior

1. Turn the observed failure into a realistic prompt with verifiable expectations. Include a regression case. For trigger changes, test both an intended request and a nearby request that should route elsewhere, without naming the skill in either prompt.
2. Freeze the original and candidate skill trees for each round and record their hashes. For a new skill, use an environment without it as the baseline. For a split, compare the old skill with the full replacement set.
3. Run each prompt in fresh, isolated sessions. Copy each snapshot into a separate disposable project's `.agents/skills/`, verify its hash, and exclude symlinks and other discoverable copies of the target. Match the project commit, dependencies, inputs, model, permissions, commands, and run count. Keep expected answers out of the prompt.
4. Compare selected skills, outputs, diffs, and test results against each expectation. Use `skill-creator` grading and benchmark tools when available, or record evidence per case manually. Report the target fix, regressions, and any unrun cases. Claim improvement only when the evidence supports it.

## Migrate published skills

- Split by distinct tasks and completion criteria. Update directory names, frontmatter, evals, cross-links, and `AGENTS.md` routing together. Document the old-to-new mapping outside the generated README table.
- Check the consumer's installed names and CLI version. Test the relevant commands in a disposable copy first. An update can leave retired skills installed.
- After confirming the merge on `main`, sync only authorized consumer projects. Preserve local edits. If the split retains the original name, update it in place and add the new skill. Use `npx skills remove <retired-name>` only for discontinued names. For universal copies, run `npx skills add https://github.com/nest-boot/nest-boot --skill <name> --agent universal --copy` for each current name.
- Compare installed files with the merged source, verify `skills-lock.json` and removal of obsolete entries, then rerun the affected prompts to check for missing or competing triggers.
