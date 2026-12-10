/** Launcher variants share the model and option catalogs of their underlying CLI. */
export function optionCatalogAgent<T extends string>(agent: T): T | 'claude' | 'codex' {
  if (agent === 'codex-api') {
    return 'codex'
  }
  return agent === 'claude-agent-teams' ? 'claude' : agent
}
