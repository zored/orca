import { matchesAiVaultQueryOperators } from '../../../shared/ai-vault/session-display/ai-vault-session-filters'
import { toComposedSearchQuery } from '../../../shared/quick-open/quick-open-path-search'
import {
  hasAiVaultSearchQueryOperators,
  type AiVaultSearchQuerySplit
} from '../../../shared/ai-vault/search/ai-vault-search-query-operators'
import type { TitleMatches } from './session-search-title-retrieval'
import type SyncDatabase from '../../sqlite/sync-database'
import type { SessionRow } from './session-search-hit-ranking'
import type { RetrievalScope } from './session-search-retrieval'

type MetadataMatches = { sessions: SessionRow[]; incomplete: boolean }

export class SessionSearchMetadata {
  constructor(
    private readonly db: SyncDatabase,
    private readonly columns: string
  ) {
    db.function('session_search_matches_title', (title, query) =>
      Number(typeof title === 'string' && foldTitle(title) === query)
    )
  }

  find(
    terms: readonly string[],
    repoTerms: readonly string[],
    scope: RetrievalScope,
    scanLimit: number
  ): MetadataMatches {
    const conditions = [...scope.filter.conditions]
    const values = [...scope.filter.values]
    if (repoTerms.length > 0) {
      const composedRepoTerms = repoTerms.map(toComposedSearchQuery)
      // Test each folder label once before evaluating individual titles.
      const cwds = this.db
        .prepare("SELECT DISTINCT coalesce(cwd, '') AS cwd FROM sessions")
        .all()
        .flatMap(({ cwd }) =>
          typeof cwd === 'string' &&
          matchesAiVaultQueryOperators(
            { cwd, filePath: '' },
            { repoTerms: composedRepoTerms, pathTerms: [] }
          )
            ? [cwd]
            : []
        )
      if (cwds.length === 0) {
        return { sessions: [], incomplete: false }
      }
      conditions.push("coalesce(cwd, '') IN (SELECT value FROM json_each(?))")
      values.push(JSON.stringify(cwds))
    }
    const read = (predicate: string, value: string): MetadataMatches => {
      const rows = this.db
        .prepare(
          `SELECT ${this.columns} FROM sessions WHERE ${[...conditions, predicate].join(' AND ')}
           ORDER BY updated_at DESC, id DESC LIMIT ?`
        )
        .iterate(...values, value, scanLimit)
      const sessions: SessionRow[] = []
      let scanned = 0
      for (const row of rows) {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Columns come from the sessions schema.
        const session = row as SessionRow
        scanned += 1
        if (scope.matchesOperators(session)) {
          sessions.push(session)
          if (sessions.length >= scope.candidateLimit) {
            break
          }
        }
      }
      return {
        sessions,
        incomplete: scanned >= scanLimit || sessions.length >= scope.candidateLimit
      }
    }
    if (terms.length === 1) {
      const exact = read('session_id = ? COLLATE NOCASE', terms[0]!)
      if (exact.sessions.length > 0 || exact.incomplete) {
        return exact
      }
    }
    return read('session_search_matches_title(title, ?) = 1', foldTitle(terms.join(' ')))
  }
}

function foldTitle(title: string): string {
  return title.trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFC')
}

export function sessionSearchOperatorPredicate(
  split: AiVaultSearchQuerySplit
): RetrievalScope['matchesOperators'] {
  if (!hasAiVaultSearchQueryOperators(split)) {
    return () => true
  }
  const repoTerms = split.repoTerms.map(toComposedSearchQuery)
  const pathTerms = split.pathTerms.map(toComposedSearchQuery)
  return ({ cwd, file_path: filePath }) =>
    matchesAiVaultQueryOperators({ cwd, filePath }, { repoTerms, pathTerms })
}

export function combineSessionTitleMatches(titled: TitleMatches, metadata: MetadataMatches) {
  const metadataIds = new Set(metadata.sessions.map((session) => session.id))
  return {
    sessions: [
      ...metadata.sessions,
      ...titled.sessions.filter((session) => !metadataIds.has(session.id))
    ],
    matches: (session: SessionRow) => titled.matches(session) || metadataIds.has(session.id),
    matchesExactMetadata: (session: SessionRow) => metadataIds.has(session.id),
    incomplete: metadata.incomplete || titled.incomplete
  }
}
