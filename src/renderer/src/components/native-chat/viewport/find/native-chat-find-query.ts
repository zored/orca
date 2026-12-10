import { createContext, useContext } from 'react'
import { foldSearchText } from '../../../../../../shared/locale-lowercase-index'

export const NativeChatFindQueryContext = createContext('')
export const NativeChatFindOpenContext = createContext(false)
export const NATIVE_CHAT_FIND_FOLD_ATTRIBUTE = 'data-native-chat-user-message-folded'
export const NATIVE_CHAT_BOT_FIND_UNFOLDED_ATTRIBUTE = 'data-native-chat-bot-find-unfolded'
export const NativeChatBotFindUnfoldedContext = createContext<boolean | undefined>(undefined)

export function useNativeChatFindQuery(): string {
  return useContext(NativeChatFindQueryContext)
}

export function useNativeChatFindOpen(): boolean {
  return useContext(NativeChatFindOpenContext)
}

/** Ignore a blank input without changing the literal spacing of a search. */
export function nativeChatFindQuery(query: string): string {
  return query.trim() ? query : ''
}

/** Case-insensitive, as the Find bar matches. */
export function nativeChatFindHits(text: string, query: string): boolean {
  const search = nativeChatFindQuery(query)
  return search.length > 0 && foldSearchText(text).includes(foldSearchText(search))
}
