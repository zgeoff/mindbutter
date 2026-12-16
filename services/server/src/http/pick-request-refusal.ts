// Picks the reason to refuse a request, or null to serve it. A web page can't reach the daemon:
// every request from a page carries an Origin header, and a page that a rebinding attack points at
// 127.0.0.1 still sends its own host in Host.
export interface RequestHeaders {
  readonly host: string | null;
  readonly origin: string | null;
}

export function pickRequestRefusal(headers: RequestHeaders, port: number): string | null {
  if (headers.origin !== null) {
    return 'The daemon refuses a request that carries an Origin header, because only a web page sends one.';
  }

  // A client leaves the port out of the Host header when it is the HTTP default, 80.
  const allowed = [`127.0.0.1:${port}`, `localhost:${port}`];

  if (port === 80) {
    allowed.push('127.0.0.1', 'localhost');
  }

  if (headers.host === null || !allowed.includes(headers.host.toLowerCase())) {
    return `The daemon serves only a Host of 127.0.0.1 or localhost on port ${port}.`;
  }

  return null;
}
