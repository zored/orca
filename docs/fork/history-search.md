# Session history by title and UUID

Robbo wanted to land on the intended indexed chat by its exact UUID or title (including emoji-only titles), even if other chats match its messages. This extends Agent Session History search without replacing message search.

- [Query modules](../../src/main/ai-vault-search/query/) contain `session-search-engine.ts`, `session-search-metadata.ts`, `session-search-hit-ranking.ts` and `session-search-retrieval.ts`. Use the existing history search boundary; no new preferences, locale keys or IPC method.
- During storage/retrieval changes, keep exact-identity ranking ahead of decoys, existing path/repo/agent/workspace constraints, retention and paging. Verify metadata-only sessions alongside message hits; do not replace existing local indexes as part of a merge.
- In v1.4.289, the duplicate-folding step prefers the title or UUID match within a group of identical transcripts.
- In v1.4.312, upstream adds indexed matching at the start of words in titles and matches for named sessions. The fork still adds exact UUID and full-title matches and prefers these copies when folding duplicate transcripts.
- Check `session-search-metadata.test.ts`, then compare exact result identity, filters and stable order against an existing index after the query settles.

Commit: `a1584ebe238`; changelog `f6a986612c6`.
