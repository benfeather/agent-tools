---
name: script-changes
description: What a change to a shell script needs before it is committed. Use before changing or committing any `.sh` file.
---

# Script changes

Before you commit a change to a `.sh` file:

1. Check its syntax with `sh -n <file>`.
2. Add a line to `CHANGES.md` at the root, which you create if it is missing: `- <file>: <what changed>`.
