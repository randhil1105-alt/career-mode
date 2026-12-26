import http from 'node:http';

export function startHealthServer({ port = Number(process.env.PORT) || 3000, host = '0.0.0.0', getStatus, log = console } = {}) {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      const snapshot = typeof getStatus === 'function' ? getStatus() : {};
      const body = JSON.stringify(
        {
          status: 'ok',
          service: 'career-mode',
          timestamp: new Date().toISOString(),
          ...snapshot,
        },
        null,
        2,
      );
      response.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      });
      response.end(body);
      return;
    }

    response.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ status: 'not_found' }));
  });

  server.on('error', (error) => {
    log.error?.('[health] Server error:', error);
  });

  server.listen(port, host, () => {
    log.log?.(`[health] Listening on http://${host}:${port}`);
  });

  return server;
}
