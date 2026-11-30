// @vitest-environment happy-dom
import { Editor } from '@tiptap/core'
import { expect, it } from 'vitest'
import { nativeChatPromptExtensions } from './native-chat-prompt-extensions'

it('does not mistake text after a pill for a list prefix and delete the pill', () => {
  const skill = { type: 'nativeChatSkill', attrs: { token: '$review', path: '/skills/review' } }
  const editor = new Editor({
    extensions: nativeChatPromptExtensions(),
    content: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [skill, { type: 'text', text: '- literal text' }]
        }
      ]
    }
  })
  try {
    editor.commands.setTextSelection(1)
    const press = (mod: 'metaKey' | 'ctrlKey') => {
      const event = new KeyboardEvent('keydown', { key: '8', shiftKey: true, [mod]: true })
      return editor.view.someProp('handleKeyDown', (handler) => handler(editor.view, event))
    }
    expect(press('metaKey') || press('ctrlKey')).toBe(true)
    expect(editor.getJSON().content?.[0].content).toEqual([
      { type: 'text', text: '- ' },
      skill,
      { type: 'text', text: '- literal text' }
    ])
  } finally {
    editor.destroy()
  }
})
