# 0006: Where a decision holds is a fixed ladder

- Date: 2026-12-02
- Decided by: the owner
- Status: decided

## Decision

Each record has a field for where its decision holds: this session, this branch, this repo, or
everywhere. Records have no field for what a decision is about. mindbutter finds that by searching
each record's text.

## Why

- The places a decision can hold make a short list. An agent can propose one, and the owner can
  correct it at a glance.
- Nobody can list everything a decision can be about, such as a tool, a language, a stage of CI, a
  product, or the way the owner likes to be spoken to.

## Rejected alternatives

| Option                                       | Why not                                                                                               |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| one open-ended scope field or free tags      | no one can list every value, so tags drift                                                            |
| anchoring a decision to the files it changed | in one studied session, it would have caught none of 16 wrongly reopened decisions (measured 2026-12) |
