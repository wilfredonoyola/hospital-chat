## What changes

<!-- One or two sentences. Link the issue: Closes #N -->

## Why

<!-- The problem or need. If there was an important decision, link the ADR. -->

## What I did not do and why

<!-- What was considered and left out on purpose: discarded alternatives,
     avoided over-engineering, accepted debt. For each point: what would make it necessary. -->

## Risks and how to revert

<!-- What can go wrong in production and how to undo it: revert the PR,
     `down` migration, feature flag. "No risk" is also a valid answer if justified. -->

## How to test it

<!-- Concrete steps: commands, endpoints, test users. -->

## Checklist

- [ ] SPEC updated or not applicable
- [ ] ADR for architecture decisions or not applicable
- [ ] Tests in this same PR: unit tests for new logic, e2e if an endpoint changes
- [ ] Reversible migration (`down`) if it touches the database
- [ ] No secrets or real data in the code
