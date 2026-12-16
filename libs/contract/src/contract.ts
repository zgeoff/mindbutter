import { attachSource } from './procedures/attach-source.ts';
import { correct } from './procedures/correct.ts';
import { get } from './procedures/get.ts';
import { index } from './procedures/index.ts';
import { list } from './procedures/list.ts';
import { record } from './procedures/record.ts';
import { retract } from './procedures/retract.ts';
import { search } from './procedures/search.ts';

export const contract = {
  decisions: { record, correct, retract, get, list, search, index, attachSource },
};
