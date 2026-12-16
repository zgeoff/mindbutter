interface SplitRequest {
  readonly port: number;
  readonly path: string;
  readonly body: unknown;
}

interface OpenSplitRequest {
  // Sends the rest of the body, and resolves with the status line of the daemon's answer, or '' when
  // the daemon closed the connection without one.
  readonly finish: () => Promise<string>;
}

// Opens a POST to the daemon and sends its headers and the first byte of its body, then returns
// once the daemon has taken the connection, so a test can act while the call is in flight.
export async function openSplitRequest(request: SplitRequest): Promise<OpenSplitRequest> {
  const body = JSON.stringify(request.body);

  const head = [
    `POST ${request.path} HTTP/1.1`,
    `Host: 127.0.0.1:${request.port}`,
    'Content-Type: application/json',
    `Content-Length: ${body.length}`,
    'Connection: close',
    '',
    '',
  ].join('\r\n');

  const closed = Promise.withResolvers<string>();
  let answer = '';

  const socket = await Bun.connect({
    hostname: '127.0.0.1',
    port: request.port,
    socket: {
      data: (_socket, chunk) => {
        answer += chunk.toString();
      },
      close: () => {
        closed.resolve(answer);
      },
      error: () => {
        closed.resolve(answer);
      },
    },
  });

  socket.write(head + body.slice(0, 1));

  // The daemon handles events in order, so once it answers this later call, it has read the headers
  // sent above.
  await fetch(`http://127.0.0.1:${request.port}/barrier`, { method: 'POST' });

  return {
    finish: async () => {
      socket.write(body.slice(1));

      const text = await closed.promise;

      return text.split('\r\n')[0] ?? '';
    },
  };
}
