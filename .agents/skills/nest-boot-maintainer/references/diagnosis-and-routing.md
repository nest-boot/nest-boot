# Diagnose and route a finding

## Locate the owner

- Reproduce on the installed version (`pnpm why @nest-boot/<pkg>`) and compare with current `main`. If the wrapper is optional to the reproduction, check the peer independently before proposing framework changes.
- For a framework defect, fix the owner in `packages/<pkg>` and test the public contract. If the API is unsettled, propose an issue first. Check for duplicates and follow the repository's authorization and private reporting rules.
- Update affected examples and bilingual docs alongside a changed public contract. If behavior is correct and only the tutorial is wrong, fix the tutorial.
- Keep private deployment and domain rules in the consumer project. Generalize examples and remove proprietary identifiers before contributing shared guidance.

## Choose an enforcement point

1. If a signature excludes an invalid call, add a compile-time rejection case.
2. If the answer depends on resolved options or providers, exercise startup with valid and invalid configurations.
3. If source structure reveals the error, check the existing ESLint rules first. Use `RuleTester` for a violation and the closest legitimate case. Offer an autofix only when the rewrite preserves behavior.
4. If the decision needs domain intent, document the decision and a concrete example. For example, a rule can flag changing a session on an existing manager. Only the caller knows which operations belong on the new fork.

Check adjacent paths when changing a constraint. A service split can move raw queries into helpers and lose transaction context. Exercise that case as well as the intended repository extraction. Keep the diagnostic actionable by describing the operation, consequence and remedy.
