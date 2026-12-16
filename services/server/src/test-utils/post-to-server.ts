import { z } from 'zod';

const responseSchema = z.object({ status: z.number(), text: z.string() });

interface PostOptions {
  readonly url: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body: unknown;
}

// Posts JSON to the daemon, and returns the status and the body text of its answer.
export async function postToServer(options: PostOptions) {
  const response = await fetch(options.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...options.headers },
    body: JSON.stringify(options.body),
  });

  return responseSchema.parse({ status: response.status, text: await response.text() });
}
