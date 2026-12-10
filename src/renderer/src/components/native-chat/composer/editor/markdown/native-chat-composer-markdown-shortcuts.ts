import type { Editor } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'

const PILL = '\uFFFC'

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

export function nativeChatComposerMarkdownShortcuts(editor: Editor) {
  return {
    'Mod-b': () => toggleInlineMarkdown(editor.view, '**'),
    'Mod-i': () => toggleInlineMarkdown(editor.view, '_'),
    'Mod-e': () => toggleInlineMarkdown(editor.view, '`'),
    'Mod-Alt-e': () => toggleInlineMarkdown(editor.view, '`'),
    'Mod-Shift-7': () => toggleMarkdownList(editor.view, true),
    'Mod-Shift-8': () => toggleMarkdownList(editor.view, false)
  }
}
