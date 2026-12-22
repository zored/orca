import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export function getForkChatBehaviorEntries() {
  return {
    collapseLiveActivity: {
      targetSectionId: 'chat-collapse-live-activity',
      title: translate(
        'components.settings.nativeChat.collapseLiveActivity',
        'Collapse live activity'
      ),
      description: translate(
        'components.settings.nativeChat.collapseLiveActivityDescription',
        'Show only a spinner while the agent works. Click it to see the current activity.'
      ),
      keywords: []
    },
    hideCommands: {
      targetSectionId: 'chat-hide-commands',
      title: translate('components.settings.nativeChat.hideCommands', 'Hide commands by default'),
      description: translate(
        'components.settings.nativeChat.hideCommandsDescription',
        'Hide tool calls and their output while the agent works. Use the eye below the activity line to change this for one chat.'
      ),
      keywords: translateSearchKeyword(
        'components.settings.nativeChat.hideCommandsSearch',
        'hide commands'
      )
    },
    collapseTldr: {
      targetSectionId: 'chat-collapse-tldr',
      title: translate(
        'components.settings.nativeChat.collapseTldr',
        'Collapse replies with a TLDR'
      ),
      description: translate(
        'components.settings.nativeChat.collapseTldrDescription',
        'Show the TLDR first. Expand the reply to read the rest.'
      ),
      keywords: []
    }
  }
}
