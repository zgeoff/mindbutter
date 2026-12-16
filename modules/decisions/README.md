**@mindbutter/decisions** holds every rule about writing and reading the owner's decisions. It
appends versions and never edits one, works out each decision's state from the latest versions, and
reaches the store and git through two ports. It does no I/O.

The design is in [Store](../../docs/design/first-build/store.md).
