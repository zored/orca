# Hide commands in desktop Native Chat

Click the eye below live activity to replace routine tool calls, command output and Codex automatic approval notices with an hourglass. Click the crossed-out eye to show them again. The conversation keeps your choice when you switch tabs. Closing the tab clears it.

**Settings → Chat UI → Behavior → Hide commands by default** starts unchecked. It applies to chats where you haven’t used the eye. [Collapse live activity](live-activity-fold.md) still controls the activity line when commands are visible.

## Merge notes

This fork adapts the filtering idea from [stablyai/orca#69207](https://github.com/stablyai/orca/pull/69207). The [desktop slot builder](../../src/renderer/src/components/native-chat/conversation/slots/native-chat-transcript-slots.ts) determines turn ownership and the streaming frontier from the original messages. It [filters blocks](../../src/renderer/src/components/native-chat/conversation/slots/native-chat-command-visibility.ts) before measuring rows and grouping tool runs. Keep the original messages for completed turns, permission handling and history.

The [eye control](../../src/renderer/src/components/native-chat/messages/reasoning/NativeChatCommandVisibility.tsx) reads the persisted `nativeChatHideCommands` default and stores overrides in tab memory. [Find](find-reveal.md) temporarily reveals commands without changing either preference.

## Checks

1. Run `ORCA_BACKGROUND_LAUNCH=1 pnpm fixtures:shot native-chat/NativeChatCommandVisibility --theme both`. Compare the two views. The progress sentence and failed command stay visible.
2. In a live chat, toggle the eye with Space. Switch tabs and return. Verify that questions, pending approvals, warnings, denials, retry and stop messages still appear.
3. Search for a hidden command with Find. Close Find and check the previous view and scroll position. After the turn ends, open **Worked for…** to inspect the commands.
4. Search Settings for “hide commands” or “скрыть команды”. Change the default and reopen the profile. Check a new chat with **Collapse live activity** on and off.
