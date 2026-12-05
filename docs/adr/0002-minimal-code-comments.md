# ADR-0002: Minimal code comments

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

AGENTS.md's documentation tiers already limit inline comments to "a durable fact about the code
as it stands," and the 2026-07-30 cleanup moved narrative out of files that had drifted to a 36%
comment density. But the tier rule only says what a comment *may* hold, not that the default is
none, and nothing addresses the failure mode most common with AI-written code: instead of
fixing a root cause, an agent writes a comment justifying the workaround, and the pattern
spreads. Adopted from the policy in the author's `project-template` (its ADR-0002).

## Decision

Default to no comments — names, types, and tests carry intent. Allowed:

- A *why* comment for a non-obvious constraint — something a future edit could silently break.
  Link the ADR, issue, or `ARCHITECTURE.md` section behind it where one exists. A constraint
  that spans files goes in `ARCHITECTURE.md` §5 once, with one-line pointers at each site,
  rather than restated in every file.
- Docs on exported props/functions whose contract the signature doesn't show.

Not allowed:

- Comments that narrate what the code does, or restate a name or test.
- Comments that justify a workaround instead of fixing it. Fix the root cause, or open an issue
  and link it.

Where a rule matters, prefer enforcing it — a lint rule, type constraint, test, or hook — over
writing it down.

## Alternatives considered

| Option | Why not |
|---|---|
| Keep the existing tier-1 wording only | Permits rather than defaults; doesn't address justify-the-workaround comments. |
| Ban all comments | Loses the rare comment that carries what the code can't — an invariant, the link to the bug behind a constraint. |
| Encourage thorough comments | Maximizes staleness; the pre-cleanup 36% density is what that produced here. |

## Consequences

Intent has to live in names, types and tests, which raises the bar for code clarity.
Cross-file invariants concentrate in `ARCHITECTURE.md`. Nothing enforces the policy yet — it's
reviewed by hand, like the rest of the documentation tiers. Existing comments aren't swept
retroactively; code is brought into line as it's touched, starting with the wanted-comics PR.
