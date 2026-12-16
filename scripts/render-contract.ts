import { resolveContractSnapshot } from '../libs/contract/src/index.ts';

const snapshot = await resolveContractSnapshot();

await Bun.write(new URL('../libs/contract/openapi.json', import.meta.url), snapshot);
