# Bot provider settings

Open the bot’s settings and choose **Agent and model**. Pick an agent, confirm the switch, then
choose a model and effort from that agent’s picker. Orca uses the models the bot’s host offers.

```sh
orca bot set --bot scratch-provider --agent codex --model gpt-6.3-astra --effort medium
```

Changing the agent clears the bot’s old model and effort. Omit `--model` to use the new agent’s default.
Orca rejects incompatible model and effort choices before saving the bot.

The owner’s Home Chat and side chats opened with **Use bot defaults** pick up provider changes on their
next turn. The current turn finishes on its original agent, and the next agent receives conversation
context. Choosing a provider or model explicitly for a side chat keeps that choice, even if it matched
the bot’s defaults when selected. Orca keeps older side chats on their existing settings when their
saved records do not say how the provider was chosen.

After merging upstream, check that `bots.update` still validates and saves the agent and launch
together, and that the native chat record still carries the source of its launch choices. Verify that
the Home Chat and an inheriting side chat switch on their next turn, while a same-value override and
an older side chat keep their settings.
