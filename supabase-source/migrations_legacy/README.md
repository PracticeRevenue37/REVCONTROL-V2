# Legacy migration copies (not applied)

These are the original hand-numbered copies. They were incomplete (several applied changes were
missing) and two used the 0025 prefix, so a fresh database could not be built from them.
`../migrations/` is now the source of truth for new databases (staging, CI): one file per change
applied to the live database, in the same order, numbered 0001, 0002, ... with no gaps or repeats.
Kept only for history. Nothing reads this folder.
