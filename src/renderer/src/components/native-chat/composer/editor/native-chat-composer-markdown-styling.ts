import { Extension } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import {
  classifyNativeChatMarkdown,
  type NativeChatMarkdownBlock,
  type NativeChatMarkdownSpanKind
} from './native-chat-composer-markdown-syntax'
import './native-chat-composer-markdown.css'

// Why: a pasted log must not make every keystroke restyle thousands of lines.
const MAX_STYLED_SIZE = 30_000
const PILL = '\uFFFC'

const SPAN_CLASS: Record<NativeChatMarkdownSpanKind, string> = {
  marker: 'native-chat-md-marker',
  'bullet-marker': 'native-chat-md-list-marker',
  bold: 'native-chat-md-bold',
  italic: 'native-chat-md-italic',
  strike: 'native-chat-md-strike',
  code: 'native-chat-md-code'
}

const BLOCK_CLASS: Record<Exclude<NativeChatMarkdownBlock['kind'], 'text' | 'heading'>, string> = {
  quote: 'native-chat-md-quote',
  bullet: 'native-chat-md-bullet',
  ordered: 'native-chat-md-ordered',
  rule: 'native-chat-md-rule',
  fence: 'native-chat-md-fence',
  code: 'native-chat-md-code-line'
}

function blockClass(block: NativeChatMarkdownBlock): string | null {
  if (block.kind === 'text') {
    return null
  }
  return block.kind === 'heading'
    ? `native-chat-md-heading native-chat-md-h${block.level}`
    : BLOCK_CLASS[block.kind]
}

/** Styles the markdown a draft already contains; the text is unchanged, so what is sent is too. */
function styleDraft(doc: ProseMirrorNode): DecorationSet {
  if (doc.content.size > MAX_STYLED_SIZE) {
    return DecorationSet.empty
  }
  const paragraphs: { node: ProseMirrorNode; pos: number }[] = []
  doc.forEach((node, offset) => {
    if (node.isTextblock) {
      paragraphs.push({ node, pos: offset })
    }
  })
  // A pill is one placeholder character, so it is never syntax and spans keep their document offsets.
  const lines = paragraphs.map(({ node }) => node.textBetween(0, node.content.size, '', PILL))
  const classified = classifyNativeChatMarkdown(lines)
  const decorations: Decoration[] = []
  paragraphs.forEach(({ node, pos }, index) => {
    const { block, spans } = classified[index]
    const className = blockClass(block)
    if (className) {
      decorations.push(Decoration.node(pos, pos + node.nodeSize, { class: className }))
    }
    for (const span of spans) {
      if (span.to > span.from) {
        decorations.push(
          Decoration.inline(pos + 1 + span.from, pos + 1 + span.to, {
            class: SPAN_CLASS[span.kind]
          })
        )
      }
    }
  })
  return DecorationSet.create(doc, decorations)
}

const key = new PluginKey<DecorationSet>('nativeChatComposerMarkdownStyling')

// Why: restyling mid-composition re-renders the IME's text node; restyle once it ends.
function requestRestyle(view: EditorView): void {
  setTimeout(() => {
    if (!view.isDestroyed && !view.composing) {
      view.dispatch(view.state.tr.setMeta(key, true).setMeta('addToHistory', false))
    }
  })
}

function toggleInlineMarkdown(view: EditorView, marker: string): boolean {
  const { state } = view
  const { selection } = state
  if (view.composing || !(selection instanceof TextSelection)) {
    return false
  }
  const { $from, $to, from, to, anchor, head } = selection
  if (!$from.sameParent($to) || !$from.parent.isTextblock) {
    return false
  }

  const start = $from.start()
  const end = $to.end()
  const size = marker.length
  const alreadyMarked =
    from - size >= start &&
    to + size <= end &&
    state.doc.textBetween(from - size, from) === marker &&
    state.doc.textBetween(to, to + size) === marker
  const tr = alreadyMarked
    ? state.tr.delete(to, to + size).delete(from - size, from)
    : state.tr.insertText(marker, to, to).insertText(marker, from, from)
  const shift = alreadyMarked ? -size : size
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, anchor + shift, head + shift)))
  return true
}

function toggleMarkdownList(view: EditorView, ordered: boolean): boolean {
  const { state } = view
  if (view.composing || !(state.selection instanceof TextSelection)) {
    return false
  }
  const { $from, to } = state.selection
  const marker = ordered ? /^\d+\. / : /^[-+*] /
  const lines: { start: number; marker: string }[] = []
  state.doc.nodesBetween($from.start() - 1, to, (node, pos) => {
    if (node.isTextblock) {
      lines.push({
        start: pos + 1,
        marker: node.textBetween(0, node.content.size, '', PILL).match(marker)?.[0] ?? ''
      })
    }
  })
  if (lines.length === 0) {
    return false
  }
  const remove = lines.every((line) => line.marker !== '')
  const tr = state.tr
  for (const [index, line] of lines.entries()) {
    const start = tr.mapping.map(line.start)
    if (remove) {
      tr.delete(start, start + line.marker.length)
    } else if (!line.marker) {
      tr.insertText(ordered ? `${index + 1}. ` : '- ', start, start)
    }
  }
  view.dispatch(tr)
  return true
}

export const NativeChatComposerMarkdownStyling = Extension.create({
  name: 'nativeChatComposerMarkdownStyling',
  addKeyboardShortcuts() {
    return {
      'Mod-b': () => toggleInlineMarkdown(this.editor.view, '**'),
      'Mod-i': () => toggleInlineMarkdown(this.editor.view, '_'),
      'Mod-e': () => toggleInlineMarkdown(this.editor.view, '`'),
      'Mod-Alt-e': () => toggleInlineMarkdown(this.editor.view, '`'),
      'Mod-Shift-7': () => toggleMarkdownList(this.editor.view, true),
      'Mod-Shift-8': () => toggleMarkdownList(this.editor.view, false)
    }
  },
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: (_, state) => styleDraft(state.doc),
          apply: (tr, previous) => {
            if (!tr.docChanged && tr.getMeta(key) !== true) {
              return previous
            }
            if (tr.getMeta('composition') !== undefined) {
              return previous.map(tr.mapping, tr.doc)
            }
            return styleDraft(tr.doc)
          }
        },
        props: {
          decorations: (state) => key.getState(state),
          handleDOMEvents: {
            compositionend: (view) => {
              requestRestyle(view)
              return false
            }
          }
        }
      })
    ]
  }
})
