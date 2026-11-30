const MODE_KEY = 'orca.activity.mode'

export function readInboxMode(): boolean {
  return sessionStorage.getItem(MODE_KEY) === 'inbox'
}

export function writeInboxMode(inbox: boolean): void {
  sessionStorage.setItem(MODE_KEY, inbox ? 'inbox' : 'threads')
}
