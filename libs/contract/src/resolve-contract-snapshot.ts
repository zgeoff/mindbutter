import { OpenAPIGenerator } from '@orpc/openapi';
import { contract } from './contract.ts';

// The contract as an OpenAPI document, which a reviewer reads to see what a change did to a
// procedure.
export async function resolveContractSnapshot(): Promise<string> {
  const generator = new OpenAPIGenerator();

  const document = await generator.generate(contract);

  return `${JSON.stringify(document, null, 2)}\n`;
}
