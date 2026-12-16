import type { AnyProcedureContract } from '@orpc/contract';
import invariant from 'tiny-invariant';

// Runs the procedure's input schema over a value, and returns the schema's own verdict.
export async function validateInput(procedure: AnyProcedureContract, input: unknown) {
  const schema = procedure['~orpc'].inputSchemas?.at(-1);

  invariant(schema, 'the procedure has an input schema');

  const result = await schema['~standard'].validate(input);

  return result;
}
