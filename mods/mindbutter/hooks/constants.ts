const RULES_OF_THE_LIST =
  'A line in [brackets] says what a short reply of theirs settled. When two lines disagree, the newer one holds. Act on what they settled here without asking again, within what it covers. Some of these requests are finished by now, and a go-ahead for one thing was for that thing. Anything not settled here or in the summary is theirs to decide.';

export const WHOLE_HEADING = `Everything the user said earlier in this session, oldest first. ${RULES_OF_THE_LIST}`;
export const CUT_HEADING = `Some of the user's messages from this session, oldest first. ${RULES_OF_THE_LIST}`;
export const MAX_LIST_CHARACTERS = 80_000;
export const MAX_MESSAGE_CHARACTERS = 2000;
export const MAX_SHORT_REPLY_CHARACTERS = 80;
export const MAX_AGENT_TEXT_CHARACTERS = 2000;
export const SHORT_REPLY_BATCH_SIZE = 15;
export const SHORT_REPLY_MODEL = 'sonnet';
export const SHORT_REPLY_TIMEOUT_MS = 60_000;
export const SHORT_REPLY_MAX_TOKENS = 4096;
export const CHANGES_MODEL = 'opus';
export const CHANGES_TIMEOUT_MS = 240_000;
export const CHANGES_MAX_TOKENS = 32_000;

// a compaction asks again once more messages than this were typed since the saved answer
export const MAX_UNREAD_MESSAGES = 20;
export const SCORE_MODEL = 'typesafe/jev-1.16';
export const SCORE_URL = 'https://openrouter.ai/api/v1/decisions';
export const SCORE_LANES = 12;
export const SCORE_TIMEOUT_MS = 30_000;
export const SCORE_RETRY_WAITS_S = [1, 2, 4];
export const MAX_FAILED_SCORES = 20;
export const MAX_SCORED_CHARACTERS = 1500;
export const MAX_SCORED_AGENT_CHARACTERS = 500;
export const KEY_TIMEOUT_MS = 10_000;

// gitleaks reads a longer input in pieces, and can miss a secret that crosses two of them
export const MAX_SCAN_BYTES = 50_000;

// the most one `$.fs.read` returns
export const READ_CHUNK_BYTES = 4 * 1024 * 1024;
