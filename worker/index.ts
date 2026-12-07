import { jsonResponse, type D1Database } from '../functions/api/_shared';
import { onRequestPost as handleAccountPost } from '../functions/api/account';
import { onRequestGet as handleLeaderboardGet } from '../functions/api/leaderboard';
import { onRequestGet as handleSaveGet, onRequestPost as handleSavePost } from '../functions/api/save';

interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

interface WorkerEnv {
  DB?: D1Database;
  ASSETS?: Fetcher;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/save') {
      if (request.method === 'GET') {
        return handleSaveGet({ request, env });
      }
      if (request.method === 'POST') {
        return handleSavePost({ request, env });
      }
      return jsonResponse({ ok: false, message: 'Method not allowed' }, 405);
    }

    if (url.pathname === '/api/account') {
      if (request.method === 'POST') {
        return handleAccountPost({ request, env });
      }
      return jsonResponse({ ok: false, message: 'Method not allowed' }, 405);
    }

    if (url.pathname === '/api/leaderboard') {
      if (request.method === 'GET') {
        return handleLeaderboardGet({ request, env });
      }
      return jsonResponse({ ok: false, message: 'Method not allowed' }, 405);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  },
};
