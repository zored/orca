import { createContext, useContext } from 'react'

export const NativeChatFindQueryContext = createContext('')
export const NativeChatFindOpenContext = createContext(false)
export const NATIVE_CHAT_FIND_FOLD_ATTRIBUTE = 'data-native-chat-user-message-folded'

export function useNativeChatFindQuery(): string {
  return useContext(NativeChatFindQueryContext)
}

export function useNativeChatFindOpen(): boolean {
  return useContext(NativeChatFindOpenContext)
}

/** Case-insensitive, as the Find bar matches. */
export function nativeChatFindHits(text: string, query: string): boolean {
  return query.length > 0 && text.toLocaleLowerCase().includes(query.toLocaleLowerCase())
}
