interface ShortReply {
  readonly id: string;
  readonly agentText: string;
  readonly reply: string;
}

// The wording was tested against the model, so it changes only with a new test of it.
export function buildLinesPrompt(replies: readonly ShortReply[]): string {
  const items = replies
    .map(
      (item) =>
        `<item id="${item.id}">\n<agent>…${item.agentText}</agent>\n<reply>${item.reply}</reply>\n</item>`,
    )
    .join('\n');

  return `Each item is a short reply that a user typed to an AI coding agent, with the end of the agent's message just before it. Someone will later read the reply without the agent's message. For each, on its own:
- When the reply only makes sense with the agent's message, such as "yep", "2" or "do it", write one line of at most 25 words saying what the user agreed to, chose, refused or asked for. Name the thing. Say no more than they settled: a yes to one case is a yes to that case.
- When the reply stands on its own, or settles nothing, answer null.

${items}

Answer with only JSON: {"<id>":"line" or null}, one entry for each item.`;
}
