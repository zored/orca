export type NestedSourceControlChange = { path: string; xy: string }

export type NestedSourceControlRepository = {
  path: string
  changes: NestedSourceControlChange[]
  error?: string
}

export type NestedSourceControlSnapshot = {
  repositories: NestedSourceControlRepository[]
  truncated: boolean
}

export type NestedSourceControlDiffRequest = { repository: string; path: string }
