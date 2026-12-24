import { expect, test } from 'bun:test';
import { createQueue } from './create-queue.ts';
import { runCompaction } from './run-compaction.ts';
import { buildAgentRow } from './test-utils/build-agent-row.ts';
import { buildCompletion } from './test-utils/build-completion.ts';
import { buildProcessResult } from './test-utils/build-process-result.ts';
import { buildScoreResponse } from './test-utils/build-score-response.ts';
import { buildStubAPI } from './test-utils/build-stub-api.ts';
import { buildTypedRow } from './test-utils/build-typed-row.ts';
import type { CompactInput } from './types.ts';

function setupTest() {
  const stub = buildStubAPI();

  const notices = new Map<string, string>();

  const serialize = createQueue();

  const encoder = new TextEncoder();

  return {
    ...stub,

    // each message is 2,000 characters in the list, so 39 of them fit
    typeMessages: (count: number) => {
      const rows = Array.from({ length: count }, (_, index) => {
        const text = `${index + 1} `.padEnd(1998, 'x');

        return buildTypedRow({ uuid: `u${index + 1}`, text });
      });

      const transcript = encoder.encode(rows.join('\n'));

      stub.files.set('/transcript.jsonl', transcript);
    },
    compact: async (trigger: CompactInput['trigger'], keyCommand: string) => {
      const summary = { role: 'user', text: 'The summary.', toolUses: [] } as const;

      const result = await runCompaction(
        stub.$,
        { trigger, messages: [] },
        () => Promise.resolve({ messages: [summary] }),
        { notices, serialize, keyCommand },
      );

      return result.messages?.[1]?.text ?? '';
    },
    getNotice: () => [...notices.values()].at(-1),
    countCompletions: () => stub.completions.filter((call) => call.model === 'opus').length,

    // the result record of the newest compaction
    readResult: (): unknown => {
      const paths = [...stub.files.keys()].filter((path) => path.endsWith('-result.json'));
      const newest = stub.files.get(paths.at(-1) ?? '');

      return JSON.parse(new TextDecoder().decode(newest));
    },
    readAllFiles: () =>
      [...stub.files]
        .filter(([path]) => path !== '/transcript.jsonl')
        .map(([, bytes]) => new TextDecoder().decode(bytes))
        .join('\n'),
  };
}

test('it asks neither model about a list that fits', async () => {
  const ctx = setupTest();

  ctx.typeMessages(39);

  await ctx.compact('auto', 'print-the-key');

  expect({
    asked: [ctx.completions.length, ctx.fetches.length, ctx.runs.length],
    notice: ctx.getNotice(),
    result: ctx.readResult(),
  }).toStrictEqual({
    asked: [0, 0, 0],
    notice: 'Handed back all 39 messages',
    result: expect.objectContaining({ schemaVersion: 2, list: 'whole', cut: null, leftOut: [] }),
  });
});

test('it keeps an old change of mind and a high score that the limit would have dropped', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  ctx.answers.changes = () => buildCompletion('[{"earlier":[1],"later":[3],"what":"gate"}]');

  ctx.answers.score = (body) => {
    const score = body.includes('"user_message":"5 ') ? 0.9 : 0.1;

    return buildScoreResponse(score);
  };

  const list = await ctx.compact('auto', 'print-the-key');

  expect({
    kept: ['- 1 x', '- 2 x', '- 3 x', '- 4 x', '- 5 x', '- 60 x'].map((start) =>
      list.includes(`\n${start}`),
    ),
    notice: ctx.getNotice(),
    result: ctx.readResult(),
  }).toStrictEqual({
    kept: [true, false, true, false, true, true],
    notice: 'Handed back 39 of 60 messages',
    result: expect.objectContaining({
      list: 'cut',
      returned: 39,
      cut: expect.objectContaining({
        changesOfMind: 2,
        newest: 18,
        scored: 19,
        heldBackBySecretScan: 0,
        isSavedChangesUsed: false,
      }),
      failures: [],
      modelCalls: [
        expect.objectContaining({ job: 'changes-of-mind', isAnswered: true }),
        expect.objectContaining({
          job: 'relevance',
          model: 'typesafe/jev-1.16',
          requests: 60,
          failedRequests: 0,
          usd: 15,
        }),
      ],
    }),
  });
});

test('it asks for the changes of mind with thinking, room and time, and each score with no retention', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  await ctx.compact('auto', 'print-the-key');

  const bodies = ctx.fetches.map((call): unknown => JSON.parse(call[1]?.body ?? ''));

  expect({ completions: ctx.completions, bodies, url: ctx.fetches[0]?.[0] }).toStrictEqual({
    completions: [
      {
        model: 'opus',
        prompt: expect.stringContaining('\n#60 60 xx'),
        maxTokens: 32_000,
        timeoutMs: 240_000,
        thinking: true,
      },
    ],
    bodies: Array.from({ length: 60 }, () =>
      expect.objectContaining({ provider: { zdr: true, data_collection: 'deny' } }),
    ),
    url: 'https://openrouter.ai/api/v1/decisions',
  });
});

test('it uses at the compaction what the precompute saved', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  await ctx.compact('precompute', 'print-the-key');

  const prepared = ctx.readResult();

  await ctx.compact('auto', 'print-the-key');

  expect({
    asked: [ctx.countCompletions(), ctx.fetches.length],
    prepared,
    used: ctx.readResult(),
  }).toStrictEqual({
    asked: [1, 60],
    prepared: expect.objectContaining({
      list: 'cut',
      returned: 0,
      cut: {
        changesOfMind: 0,
        newest: 0,
        scored: 0,
        heldBackBySecretScan: 0,
        isSavedChangesUsed: false,
        returnedBy: [],
      },
      leftOut: Array.from({ length: 60 }, (_, index) => ({
        id: `u${index + 1}`,
        step: 'precompute',
      })),
    }),
    used: expect.objectContaining({
      modelCalls: [],
      cut: expect.objectContaining({ isSavedChangesUsed: true }),
    }),
  });
});

test.each([
  [20, 1],
  [21, 2],
])('it asks again for changes of mind only past 20 new messages: %i', async (added, asked) => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  await ctx.compact('auto', '');

  ctx.typeMessages(60 + added);

  await ctx.compact('auto', '');

  // the newest answer is the saved one, so this asks for nothing
  await ctx.compact('manual', '');

  expect(ctx.countCompletions()).toBe(asked);
});

test('it asks for a score only for the messages that have none', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  await ctx.compact('auto', 'print-the-key');

  ctx.typeMessages(62);

  await ctx.compact('auto', 'print-the-key');

  expect(ctx.fetches).toHaveLength(62);
});

test('it keeps the answer for changes of mind that another compaction saved meanwhile', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  const numbers = [1, 2];

  ctx.answers.changes = () =>
    buildCompletion(`[{"earlier":[${numbers.shift()}],"later":[60],"what":"gate"}]`);

  const lists = await Promise.all([ctx.compact('auto', ''), ctx.compact('auto', '')]);

  expect(lists.map((list) => list.includes('\n- 1 x'))).toStrictEqual([true, true]);
});

test('it never sends a message the secret scan flags, and counts it', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  // the first message is the first text of the first input
  ctx.answers.scan = (input) => {
    const isFirst = input.startsWith('\n1 x');

    return isFirst
      ? buildProcessResult(1, '[{"StartLine":2,"EndLine":2}]')
      : buildProcessResult(0, '[]');
  };

  await ctx.compact('auto', 'print-the-key');

  expect({
    sent: ctx.fetches.length,
    isFirstSent: ctx.fetches.some((call) => call[1]?.body?.includes('"user_message":"1 ') === true),
    notice: ctx.getNotice(),
    result: ctx.readResult(),
  }).toStrictEqual({
    sent: 59,
    isFirstSent: false,
    notice: 'Handed back 39 of 60 messages',
    result: expect.objectContaining({
      cut: expect.objectContaining({ heldBackBySecretScan: 1 }),
      leftOut: expect.arrayContaining([{ id: 'u1', step: 'secret-scan' }]),
    }),
  });
});

test('it scans the text it sends, out of reach of a repo config or a comment in a message', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  await ctx.compact('auto', 'print-the-key');

  const scans = ctx.runs.filter((run) => run[0][0] === 'gitleaks');
  const scanned = scans.map((run) => run[1]?.stdin).join('\n');

  const sent = ctx.fetches.map((call) => {
    const body: unknown = JSON.parse(call[1]?.body ?? '');

    if (
      typeof body !== 'object' ||
      body === null ||
      !('state' in body) ||
      typeof body.state !== 'object' ||
      body.state === null ||
      !('user_message' in body.state) ||
      typeof body.state.user_message !== 'string'
    ) {
      throw new Error('a request without a user message');
    }

    return body.state.user_message;
  });

  expect({
    isAllScanned: sent.every((text) => scanned.includes(text)),
    argv: scans[0]?.[0],
    cwd: scans[0]?.[1]?.cwd,
  }).toStrictEqual({
    isAllScanned: true,
    argv: expect.arrayContaining(['--redact', '--ignore-gitleaks-allow']),
    cwd: '/',
  });
});

test.each([
  ['a failed run', () => buildProcessResult(126, '')],
  ['a report it cannot read', () => buildProcessResult(1, 'not json')],
  ['an error that reports nothing', () => buildProcessResult(1, '[]')],
  ['a report cut short', () => ({ ...buildProcessResult(0, '[]'), isStdoutTruncated: true })],
])('it sends nothing after %s of the secret scan', async (_name, scan) => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  ctx.answers.scan = scan;

  await ctx.compact('auto', 'print-the-key');

  expect({
    sent: ctx.fetches.length,
    notice: ctx.getNotice(),
    result: ctx.readResult(),
  }).toStrictEqual({
    sent: 0,
    notice: 'Handed back 39 of 60 messages, without the scores',
    result: expect.objectContaining({
      failures: [{ step: 'scores-scan', reason: 'unreadable-report' }],
    }),
  });
});

test('it counts a message that one scan flagged when another scan fails', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  // the first message is the first text of the first input
  ctx.answers.scan = (input) =>
    input.startsWith('\n1 x')
      ? buildProcessResult(1, '[{"StartLine":2,"EndLine":2}]')
      : buildProcessResult(2, '');

  await ctx.compact('auto', 'print-the-key');

  expect({ sent: ctx.fetches.length, result: ctx.readResult() }).toStrictEqual({
    sent: 0,
    result: expect.objectContaining({
      cut: expect.objectContaining({ heldBackBySecretScan: 1 }),
      leftOut: expect.arrayContaining([{ id: 'u1', step: 'secret-scan' }]),
      failures: [{ step: 'scores-scan', reason: 'unreadable-report' }],
    }),
  });
});

test('it scans the middle that a long message loses before it is sent', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  const text = `${'a'.repeat(1000)} the padlock opens on 4417 ${'b'.repeat(1000)}`;
  const typed = ctx.files.get('/transcript.jsonl');
  const transcript = `${buildTypedRow({ uuid: 'long', promptId: 'long', text })}\n${new TextDecoder().decode(typed)}`;
  const scanned: string[] = [];

  ctx.files.set('/transcript.jsonl', new TextEncoder().encode(transcript));

  ctx.answers.scan = (input) => {
    scanned.push(input);

    return buildProcessResult(0, '[]');
  };

  await ctx.compact('auto', 'print-the-key');

  const sent = ctx.fetches.map(([, init]) => init?.body ?? '');

  expect({
    isScanned: scanned.some((input) => input.includes('opens on 4417')),
    isSent: sent.some((body) => String(body).includes('opens on 4417')),
  }).toStrictEqual({ isScanned: true, isSent: false });
});

test('it sends the end of an agent message with a long run of whitespace in it', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  const text = `Keep the shed${' '.repeat(2200)}until spring.`;
  const typed = ctx.files.get('/transcript.jsonl');
  const transcript = `${buildAgentRow(text)}\n${new TextDecoder().decode(typed)}`;

  ctx.files.set('/transcript.jsonl', new TextEncoder().encode(transcript));

  await ctx.compact('auto', 'print-the-key');

  const body: unknown = JSON.parse(ctx.fetches[0]?.[1]?.body ?? '');

  expect(body).toMatchObject({ state: { agent_message_before: 'Keep the shed until spring.' } });
});

test('it adds up the costs it was given, and counts the answers that gave none', async () => {
  const ctx = setupTest();

  ctx.typeMessages(41);

  const answers = [{ status: 200, ok: true, headers: {}, text: 'not json' }];

  ctx.answers.score = () => answers.shift() ?? buildScoreResponse(0.5);

  await ctx.compact('auto', 'print-the-key');

  expect(ctx.readResult()).toMatchObject({
    modelCalls: [{}, { job: 'relevance', requests: 42, usd: 10.25, unpricedRequests: 1 }],
  });
});

test('it sends nothing when gitleaks is missing', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  ctx.answers.scan = () => {
    throw Object.assign(new Error('gitleaks'), { code: 'ENOENT' });
  };

  await ctx.compact('auto', 'print-the-key');

  expect({
    sent: ctx.fetches.length,
    notice: ctx.getNotice(),
    result: ctx.readResult(),
  }).toStrictEqual({
    sent: 0,
    notice: 'Handed back 39 of 60 messages, without the scores',
    result: expect.objectContaining({ failures: [{ step: 'scores-scan', reason: 'ENOENT' }] }),
  });
});

test('it takes an empty key command as a setting: the newest messages, and no failure', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  const list = await ctx.compact('auto', '');

  expect({
    oldest: list.split('\n')[3]?.slice(0, 6),
    ran: ctx.runs.length,
    notice: ctx.getNotice(),
    result: ctx.readResult(),
  }).toStrictEqual({
    oldest: '- 22 x',
    ran: 0,
    notice: 'Handed back 39 of 60 messages',
    result: expect.objectContaining({ failures: [] }),
  });
});

test.each([
  ['exits with an error', buildProcessResult(1, 'half-a-key'), 'command-failed'],
  ['prints nothing', buildProcessResult(0, '\n'), 'no-key'],
  ['prints more than a key', buildProcessResult(0, 'half-a-key and words'), 'no-key'],
])('it goes on without scores when the key command %s', async (_name, answer, reason) => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  ctx.answers.key = () => answer;

  await ctx.compact('auto', 'print-the-key');

  expect({
    sent: ctx.fetches.length,
    notice: ctx.getNotice(),
    result: ctx.readResult(),
    isLeaked: ctx.readAllFiles().includes('half-a-key'),
  }).toStrictEqual({
    sent: 0,
    notice: 'Handed back 39 of 60 messages, without the scores',
    result: expect.objectContaining({ failures: [{ step: 'scores-key', reason }] }),
    isLeaked: false,
  });
});

test.each([429, 500])(
  'it gives up on the scores after 20 failed messages on a %i',
  async (status) => {
    const ctx = setupTest();

    ctx.typeMessages(100);

    ctx.answers.score = () => ({ status, ok: false, headers: {}, text: 'busy' });

    await ctx.compact('auto', 'print-the-key');

    const waits = ctx.runs.filter((run) => run[0][0] === 'sleep').map((run) => run[0][1]);

    expect({
      // two rounds of 12 lanes, 4 tries each, and none after the 20th failure
      sent: ctx.fetches.length <= 96,
      waits: [...new Set(waits)],
      notice: ctx.getNotice(),
      result: ctx.readResult(),
    }).toStrictEqual({
      sent: true,
      waits: ['1', '2', '4'],
      notice: 'Handed back 39 of 100 messages, without the scores',
      result: expect.objectContaining({
        failures: [{ step: 'scores-model', reason: `http-${status}` }],
        modelCalls: [
          expect.objectContaining({ job: 'changes-of-mind' }),
          expect.objectContaining({
            job: 'relevance',
            requests: ctx.fetches.length,
            failedRequests: ctx.fetches.length,
            usd: 0,
            isAnswered: false,
            reason: `http-${status}`,
          }),
        ],
      }),
    });
  },
);

test('it asks once about a message the service refuses', async () => {
  const ctx = setupTest();

  ctx.typeMessages(41);

  const statuses = [401];

  ctx.answers.score = () => {
    const status = statuses.shift();

    return status === undefined
      ? buildScoreResponse(0.5)
      : { status, ok: false, headers: {}, text: '' };
  };

  await ctx.compact('auto', 'print-the-key');

  expect(ctx.fetches).toHaveLength(41);
});

test('it scores a message on a later try', async () => {
  const ctx = setupTest();

  ctx.typeMessages(41);

  const statuses = [429, 500];

  ctx.answers.score = () => {
    const status = statuses.shift();

    return status === undefined
      ? buildScoreResponse(0.5)
      : { status, ok: false, headers: {}, text: '' };
  };

  await ctx.compact('auto', 'print-the-key');

  expect({
    sent: ctx.fetches.length,
    notice: ctx.getNotice(),
    result: ctx.readResult(),
  }).toStrictEqual({
    sent: 43,
    notice: 'Handed back 39 of 41 messages',
    result: expect.objectContaining({
      failures: [],
      modelCalls: [expect.anything(), expect.objectContaining({ requests: 43, failedRequests: 2 })],
    }),
  });
});

test.each([
  ['unreadable', () => buildCompletion('I found none.'), 'unreadable-answer'],
  ['missing', () => ({ ...buildCompletion(''), isAnswered: false, reason: 'aborted' }), 'aborted'],
])('it goes on when the answer on changes of mind is %s', async (_name, answer, reason) => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  ctx.answers.changes = answer;

  await ctx.compact('auto', 'print-the-key');

  expect({ notice: ctx.getNotice(), result: ctx.readResult() }).toStrictEqual({
    notice: 'Handed back 39 of 60 messages, without checking for changes of mind',
    result: expect.objectContaining({
      failures: [{ step: 'changes-model', reason }],
      cut: expect.objectContaining({ changesOfMind: 0 }),
    }),
  });
});

test('it puts the key and its command in no file, notice or log, a failure that quotes them included', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  let sent = 0;

  ctx.answers.score = () => {
    sent += 1;

    if (sent > 30) {
      throw new Error(`refused ${JSON.stringify(ctx.fetches.at(-1))}`);
    }

    return buildScoreResponse(0.5);
  };

  const list = await ctx.compact('auto', 'print-the-key');

  const written = [ctx.readAllFiles(), ctx.logs.join('\n'), ctx.getNotice(), list].join('\n');

  expect({
    authorization: ctx.fetches[0]?.[1]?.headers?.['authorization'],
    hasKey: written.includes('key-for-tests'),
    hasCommand: written.includes('print-the-key'),
    hasFailure: written.includes('scores-model'),
  }).toStrictEqual({
    authorization: 'Bearer key-for-tests',
    hasKey: false,
    hasCommand: false,
    hasFailure: true,
  });
});

test('it saves the changes of mind by message ID, without what the model said of them', async () => {
  const ctx = setupTest();

  ctx.typeMessages(60);

  ctx.answers.changes = () =>
    buildCompletion('[{"earlier":[1],"later":[3,99],"what":"the gate is blue"}]');

  await ctx.compact('auto', '');

  const saved = ctx.files.get('/state/mindbutter/sessions/session-1/changes.json');

  expect(JSON.parse(new TextDecoder().decode(saved))).toStrictEqual({
    lastReadID: 'u60',
    changes: [{ earlierIDs: ['u1'], laterIDs: ['u3'] }],
  });
});
