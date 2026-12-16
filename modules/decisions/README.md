**@mindbutter/decisions** holds every rule about writing and reading the owner's decisions. It
appends versions and never edits one, works out each decision's state from the latest versions, and
reaches the store, git and the encoder through three ports. It does no I/O.

Search merges a keyword ranking and a ranking by meaning with reciprocal rank fusion. With no
`Encoder` wired, search ranks by keywords.

The design is in [Store](../../docs/design/first-build/store.md) and
[Search](../../docs/design/first-build/search.md).
