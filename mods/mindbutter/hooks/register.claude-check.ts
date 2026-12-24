import { expect, test } from 'claude-code/testing';
import { CUT_HEADING, WHOLE_HEADING } from './constants.ts';
import { buildAgentRow } from './test-utils/build-agent-row.ts';
import {
  STUB_SESSION_DIR,
  STUB_TRANSCRIPT_PATH,
  buildStubHost,
} from './test-utils/build-stub-host.ts';
import { buildTypedRow } from './test-utils/build-typed-row.ts';
import { collectLog } from './test-utils/collect-log.ts';

test('it hands back the typed messages after the summary, with the line on a short reply', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(
    STUB_TRANSCRIPT_PATH,
    [
      buildAgentRow('Shall I paint the shed green?'),
      buildTypedRow({ uuid: 'u1', text: 'yes do' }),
    ].join('\n'),
  );

  host.model = () => ({
    isAnswered: true,
    text: '{"u1":"Agreed to paint the shed green."}',
    usage: {
      input_tokens: 1,
      output_tokens: 1,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
  });

  const result = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  expect(result).toStrictEqual({
    messages: [
      { role: 'user', text: 'The summary.', toolUses: [] },
      {
        role: 'user',
        text: `<system-reminder>\n${WHOLE_HEADING}\n\n- yes do [Agreed to paint the shed green.]\n</system-reminder>`,
        toolUses: [],
      },
    ],
  });
});

test('it leaves one list after two compactions in a row', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'paint the shed green' }));

  const first = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  // the next summary keeps the earlier list among the messages
  host.compaction = { messages: first.messages ?? [] };

  const second = await $.session.compact({ trigger: 'manual', messages: first.messages ?? [] });

  expect({ second, summarised: host.summarised[1] }).toStrictEqual({
    second: first,
    summarised: [{ role: 'user', text: 'The summary.', toolUses: [] }],
  });
});

test('it leaves one list with the newest message after a precompute that is then used', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'paint the shed green' }));

  const prepared = await $.session.compact({
    trigger: 'precompute',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  host.files.set(
    STUB_TRANSCRIPT_PATH,
    [
      buildTypedRow({ uuid: 'u1', text: 'paint the shed green' }),
      buildTypedRow({ uuid: 'u2', text: 'and the gate blue' }),
    ].join('\n'),
  );

  host.compaction = { messages: prepared.messages ?? [] };

  const used = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  expect({ prepared, used }).toStrictEqual({
    prepared: { messages: [{ role: 'user', text: 'The summary.', toolUses: [] }] },
    used: {
      messages: [
        { role: 'user', text: 'The summary.', toolUses: [] },
        {
          role: 'user',
          text: `<system-reminder>\n${WHOLE_HEADING}\n\n- paint the shed green\n- and the gate blue\n</system-reminder>`,
          toolUses: [],
        },
      ],
    },
  });
});

test("it leaves a subagent's compaction alone", async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'paint the shed green' }));

  const result = await $.session.compact({
    trigger: 'auto',
    agentId: 'agent-1',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  expect({ result, files: [...host.files.keys()] }).toStrictEqual({
    result: { messages: [{ role: 'user', text: 'The summary.', toolUses: [] }] },
    files: [STUB_TRANSCRIPT_PATH],
  });
});

test('it returns a skip as it is', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'paint the shed green' }));

  host.compaction = { skip: 'blocked by a hook' };

  const result = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  expect(result).toStrictEqual({ skip: 'blocked by a hook' });
});

test('it adds nothing when the user typed nothing', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildAgentRow('Working on it.'));

  const result = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  expect(result).toStrictEqual({
    messages: [{ role: 'user', text: 'The summary.', toolUses: [] }],
  });
});

test('it never asks again for a saved line, a null one included', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(
    STUB_TRANSCRIPT_PATH,
    [
      buildTypedRow({ uuid: 'u1', text: 'yes' }),
      buildTypedRow({ uuid: 'u2', text: 'thanks' }),
    ].join('\n'),
  );

  host.model = () => ({
    isAnswered: true,
    text: '{"u1":"Agreed.","u2":null}',
    usage: {
      input_tokens: 1,
      output_tokens: 1,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
  });

  await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  expect(host.prompts).toHaveLength(1);
});

test('it asks next time for an ID the answer missed', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(
    STUB_TRANSCRIPT_PATH,
    [
      buildTypedRow({ uuid: 'u1', text: 'yes' }),
      buildTypedRow({ uuid: 'u2', text: 'thanks' }),
    ].join('\n'),
  );

  host.model = () => ({
    isAnswered: true,
    text: '{"u1":"Agreed."}',
    usage: {
      input_tokens: 1,
      output_tokens: 1,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
  });

  await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  expect([
    host.prompts[1]?.includes('id="u1"'),
    host.prompts[1]?.includes('id="u2"'),
  ]).toStrictEqual([false, true]);
});

test('it finishes the compaction and logs a model call that timed out', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'yes' }));

  host.model = () => ({
    isAnswered: false,
    reason: 'aborted',
    usage: {
      input_tokens: 0,
      output_tokens: 0,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
  });

  const result = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  const log = collectLog(host.files);

  expect([
    result.messages?.length,
    log.includes('"failures":[{"step":"lines-model","reason":"aborted"}]'),
  ]).toStrictEqual([2, true]);
});

test('it finishes the compaction and logs a model call that throws', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'yes' }));

  host.model = () => {
    throw new Error('model refused');
  };

  const result = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  const log = collectLog(host.files);

  expect([result.messages?.length, log.includes('"step":"lines-model"')]).toStrictEqual([2, true]);
});

test('it finishes the compaction and logs a transcript it cannot read', async ($, on) => {
  const host = buildStubHost(on);

  const result = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  const log = collectLog(host.files);

  expect([result, log.includes('"step":"transcript"')]).toStrictEqual([
    { messages: [{ role: 'user', text: 'The summary.', toolUses: [] }] },
    true,
  ]);
});

test('it finishes the compaction when the log cannot be written', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'paint the shed green' }));

  host.fail.writes = '/log/';

  const result = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  expect(result.messages).toHaveLength(2);
});

test('it leaves the records of an earlier compaction as they are', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'paint the shed green' }));
  host.files.set(`${STUB_SESSION_DIR}/log/earlier-result.json`, 'earlier record\n');

  await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  expect(host.files.get(`${STUB_SESSION_DIR}/log/earlier-result.json`)).toBe('earlier record\n');
});

test('it logs a failed save of the lines and still hands them back', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'yes' }));

  host.fail.writes = 'lines.json';

  host.model = () => ({
    isAnswered: true,
    text: '{"u1":"Agreed."}',
    usage: {
      input_tokens: 1,
      output_tokens: 1,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
  });

  const result = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  const log = collectLog(host.files);

  expect([
    result.messages?.[1]?.text.includes('- yes [Agreed.]'),
    log.includes('"step":"lines-write"'),
  ]).toStrictEqual([true, true]);
});

test('it writes a start and a result for each compaction, with no message text or line', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(
    STUB_TRANSCRIPT_PATH,
    [
      buildAgentRow('Shall I fell the walnut?'),
      buildTypedRow({ uuid: 'u1', text: 'no, never' }),
    ].join('\n'),
  );

  host.model = () => ({
    isAnswered: true,
    text: '{"u1":"Refused to fell the walnut."}',
    usage: {
      input_tokens: 1,
      output_tokens: 1,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
  });

  await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  const log = collectLog(host.files);

  expect([
    log.match(/"type":"(?:start|result)"/gu),
    log.includes('never'),
    log.includes('walnut'),
  ]).toStrictEqual([['"type":"start"', '"type":"result"'], false, false]);
});

test('it draws the list as one line that counts the messages', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'paint the shed green' }));

  const result = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  const ui = await $.ui.mount({
    plugin: 'mindbutter',
    surface: 'terminal',
    component: 'UserMessage',
    props: { text: result.messages?.[1]?.text ?? '', isExpanded: false },
  });

  const line = await ui.find({ type: 'Text' });

  expect(line?.text).toBe('Handed back your 1 message');
});

test('it says when the notes on short replies are missing', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'yes' }));

  host.model = () => ({
    isAnswered: false,
    reason: 'aborted',
    usage: {
      input_tokens: 0,
      output_tokens: 0,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
  });

  const result = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  const ui = await $.ui.mount({
    plugin: 'mindbutter',
    surface: 'terminal',
    component: 'UserMessage',
    props: { text: result.messages?.[1]?.text ?? '', isExpanded: false },
  });

  const line = await ui.find({ type: 'Text' });

  expect(line?.text).toBe('Handed back your 1 message, without the notes on short replies');
});

test('it counts the entries of a list it did not build in this process', async ($, on) => {
  buildStubHost(on);

  const ui = await $.ui.mount({
    plugin: 'mindbutter',
    surface: 'terminal',
    component: 'UserMessage',
    props: { text: `${CUT_HEADING}\n\n- one\n  - two\n- three`, isExpanded: false },
  });

  const line = await ui.find({ type: 'Text' });

  expect(line?.text).toBe('Handed back 2 of your messages');
});

test('it says and logs when an answer misses a reply that was asked about', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'yes' }));

  host.model = () => ({
    isAnswered: true,
    text: '{}',
    usage: {
      input_tokens: 1,
      output_tokens: 1,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
  });

  const result = await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  const ui = await $.ui.mount({
    plugin: 'mindbutter',
    surface: 'terminal',
    component: 'UserMessage',
    props: { text: result.messages?.[1]?.text ?? '', isExpanded: false },
  });

  const line = await ui.find({ type: 'Text' });

  const log = collectLog(host.files);

  expect([
    line?.text,
    log.includes('"failures":[{"step":"lines-model","reason":"missing-answer"}]'),
  ]).toStrictEqual(['Handed back your 1 message, without the notes on short replies', true]);
});

test('it logs no text of a failed model call whose reason it does not know', async ($, on) => {
  const host = buildStubHost(on);

  host.files.set(STUB_TRANSCRIPT_PATH, buildTypedRow({ uuid: 'u1', text: 'yes' }));

  host.model = () => ({
    isAnswered: false,
    reason: 'Keep the blue gate.',
    usage: {
      input_tokens: 0,
      output_tokens: 0,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
  });

  await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  const log = collectLog(host.files);

  expect([log.includes('blue gate'), log.includes('"reason":"unknown"')]).toStrictEqual([
    false,
    true,
  ]);
});

test(
  'it cuts a long list by changes of mind and scores, with the key from its setting',
  { options: { jevKeyCommand: 'print-the-key' } },
  async ($, on) => {
    const host = buildStubHost(on);

    const rows = Array.from({ length: 60 }, (_, index) =>
      buildTypedRow({ uuid: `u${index + 1}`, text: `${index + 1} `.padEnd(1998, 'x') }),
    );

    host.files.set(STUB_TRANSCRIPT_PATH, rows.join('\n'));

    host.changes = () => ({
      isAnswered: true,
      text: '[{"earlier":[1],"later":[60],"what":"the shed is blue"}]',
      usage: {
        input_tokens: 1,
        output_tokens: 1,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
      },
    });

    const result = await $.session.compact({
      trigger: 'auto',
      messages: [{ role: 'user', text: 'hello', toolUses: [] }],
    });

    const list = result.messages?.[1]?.text ?? '';

    const ui = await $.ui.mount({
      plugin: 'mindbutter',
      surface: 'terminal',
      component: 'UserMessage',
      props: { text: list, isExpanded: false },
    });

    const line = await ui.find({ type: 'Text' });

    const written = [...host.files.values(), ...host.logged].join('\n');

    expect({
      notice: line?.text,
      isOldestKept: list.includes('\n- 1 xx'),
      isSecondKept: list.includes('\n- 2 xx'),
      asked: [host.changesPrompts.length, host.requests.length],
      authorization: host.requests[0]?.authorization,
      isLeaked: written.includes('key-for-tests') || written.includes('print-the-key'),
    }).toStrictEqual({
      notice: 'Handed back 39 of 60 messages',
      isOldestKept: true,
      isSecondKept: false,
      asked: [1, 60],
      authorization: 'Bearer key-for-tests',
      isLeaked: false,
    });
  },
);

test('it sends nothing for scores when the key command is not set', async ($, on) => {
  const host = buildStubHost(on);

  const rows = Array.from({ length: 60 }, (_, index) =>
    buildTypedRow({ uuid: `u${index + 1}`, text: `${index + 1} `.padEnd(1998, 'x') }),
  );

  host.files.set(STUB_TRANSCRIPT_PATH, rows.join('\n'));

  await $.session.compact({
    trigger: 'auto',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  expect([host.changesPrompts.length, host.requests.length, host.runs.length]).toStrictEqual([
    1, 0, 0,
  ]);
});

test(
  'it finishes the compaction when gitleaks cannot start',
  { options: { jevKeyCommand: 'print-the-key' } },
  async ($, on) => {
    const host = buildStubHost(on);

    const rows = Array.from({ length: 60 }, (_, index) =>
      buildTypedRow({ uuid: `u${index + 1}`, text: `${index + 1} `.padEnd(1998, 'x') }),
    );

    host.files.set(STUB_TRANSCRIPT_PATH, rows.join('\n'));

    host.run = () => {
      throw new Error('no such program');
    };

    const result = await $.session.compact({
      trigger: 'auto',
      messages: [{ role: 'user', text: 'hello', toolUses: [] }],
    });

    expect([
      result.messages?.length,
      host.requests.length,
      collectLog(host.files).includes('"step":"scores-scan"'),
    ]).toStrictEqual([2, 0, true]);
  },
);
