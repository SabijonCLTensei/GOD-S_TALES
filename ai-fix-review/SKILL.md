---
name: ai-fix-review
description: Use when an AI coding agent is asked to fix, debug, refactor, or patch code. Forces root-cause reasoning, minimal changes, explicit verification, and human review so users keep judgment instead of blindly accepting AI patches.
version: 1.0.0
author: Luna / Muhammad
license: MIT
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [debugging, ai-assisted-coding, root-cause, code-review, verification]
    related_skills: [systematic-debugging, test-driven-development, requesting-code-review]
---

# AI Fix Review

## Overview

AI can write patches quickly. Speed is not correctness.

This skill prevents blind AI-generated fixes by forcing an agent to investigate before patching, explain the root cause, make the smallest safe change, verify the result, and record the lesson. It is designed for Claude Code, Codex, Hermes, Cursor, OpenCode, Copilot-style agents, and any CLI where the user is tempted to say "just let AI fix it."

Core principle:

```text
AI may produce the patch.
The human must retain judgment.
```

Do not use AI to avoid debugging. Use AI to debug deeper, faster, and with evidence.

## When to Use

Use this skill whenever:

- The user asks: "fix this bug", "debug this", "why is this broken", "make it work"
- An AI coding agent proposes a patch
- A previous AI-generated fix failed or created a new issue
- The code appears to work but the root cause is unclear
- The change touches production logic, auth, data flow, billing, database, deployment, tests, or user-visible behavior
- The user wants to learn from the fix, write a case study, or build debugging portfolio evidence

Do **not** use this as a heavy process for typo-only edits, pure formatting, or changes where no behavior is involved. Still verify those changes before claiming done.

## Iron Law

```text
NO AI PATCH IS TRUSTED UNTIL ROOT CAUSE + VERIFICATION ARE EXPLAINED.
```

A passing build is not enough. A green test is not enough. A clean diff is not enough. The agent must explain why the fix works and what risk remains.

## Sensitive Data and Privacy

Treat bug reports, diffs, logs, screenshots, stack traces, and verification output as potentially sensitive.

Before sending content to any external AI service, review artifact, or public portfolio note:

- redact API keys, tokens, passwords, cookies, credentials, connection strings, and session IDs
- redact customer data, personal data, email addresses, phone numbers, medical/financial details, and private identifiers
- remove proprietary repo paths, internal hostnames, private issue numbers, and company/customer names unless disclosure is explicitly allowed
- do not paste `.env`, credential files, keychains, private SSH keys, or raw production data
- if evidence contains sensitive details, summarize the relevant technical signal and mark the redaction clearly as `[REDACTED]`

Privacy is part of correctness. A useful debugging note that leaks secrets is a failed fix review.

## Operating Model

Use this mental split:

```text
AI = hands, search, drafts, patch generation
Human/reviewer = judgment, scope, correctness, tradeoff, verification standard
```

The AI may:

- read error output and relevant files
- search docs or examples
- propose hypotheses
- write a minimal patch
- write or suggest regression tests
- summarize the lesson

The reviewer must still be able to answer:

1. What failed?
2. Why did it fail?
3. What changed?
4. Why does the change fix the mechanism?
5. How was it verified?
6. What could still break?

If those cannot be answered, the fix may be applied, but it is not understood.

## Required Workflow

### Phase 0 — Freeze Scope

Before touching files, define the boundary:

```text
Goal:
Known symptom:
Files likely involved:
Files that must not be touched:
Verification target:
Rollback path:
```

No opportunistic refactors. No "while I'm here" edits. No formatting churn unless formatting is the issue.

### Phase 1 — Investigate Before Fixing

Before editing code, gather evidence:

1. Read the full error message, logs, failing test output, or user-visible behavior
2. Reproduce the issue if possible
3. Identify exact files, functions, routes, commands, or data involved
4. Check recent changes if relevant
5. Trace data/control flow upstream to the likely source
6. State a root-cause hypothesis

Do not patch before this.

### Phase 2 — Explain Root Cause

Before proposing a fix, output:

```text
Problem:
[visible failure]

Symptoms:
[evidence: error text, test name, log line, screenshot observation, repro step]

Root Cause:
[actual source of failure]

Why This Happens:
[mechanism; not just "X was wrong"]

Confidence:
High / Medium / Low, with reason
```

If the root cause is uncertain, say so and collect more evidence. Do not use uncertainty as permission to guess.

Low confidence means stop: do not proceed to a patch until the missing evidence is named and gathered, or explicitly report that the fix cannot be trusted yet.
