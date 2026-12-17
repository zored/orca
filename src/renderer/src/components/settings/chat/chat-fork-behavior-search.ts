import { translate } from '@/i18n/i18n'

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
