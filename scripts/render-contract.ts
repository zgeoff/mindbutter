import { resolveContractSnapshot } from '@mindbutter/contract';

const snapshot = await resolveContractSnapshot();

await Bun.write(new URL('../libs/contract/openapi.json', import.meta.url), snapshot);
