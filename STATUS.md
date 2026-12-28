# Status
Updated: 2026-12-28

## Current state
- Active slice: [P001-S05](plans/P001-pricing-matrix/P001-S05-suitelet.md) Price update Suitelet. Give the authorized roles one screen to change Price Families and Margin Families, queue the recalculation and follow its result.
- Increment 1 is deployed to sandbox and verified. Increment 2 is written and not deployed.

## Next step
User: review the code of P001-S05 increment 2 and run `npm test` and `suitecloud project:validate`. Then approve the sandbox deploy (A-04) for P001-S05-T06 and T07.

## Blockers
- None.

## Unverified
- `suitecloud project:validate` on a fresh clone: `deploy.xml` paths point to folders git does not track.
- Whether workflows (not user events) run in a scripted import with "Run Server SuiteScript and Trigger Workflows" off: gate (c) probed user events only.
