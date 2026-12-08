import { safeStorage, shell } from 'electron';
import crypto from 'node:crypto';
import http from 'node:http';
import type {
  CalendarConnection,
  CalendarProvider,
  CalendarSyncResult,
} from '../../src/types/models';
import type { SqliteDb } from '../db/client';
import { CalendarRepository } from '../db/repositories/calendar.repo';

function encryptToken(token: string): string {
  if (safeStorage.isEncryptionAvailable()) {
    return `enc:${safeStorage.encryptString(token).toString('base64')}`;
  }
  return `plain:${token}`;
}

function decryptToken(stored: string | null): string | null {
  if (!stored) return null;
  if (stored.startsWith('enc:') && safeStorage.isEncryptionAvailable()) {
    const buf = Buffer.from(stored.slice(4), 'base64');
    return safeStorage.decryptString(buf);
  }
  if (stored.startsWith('plain:')) {
    return stored.slice(6);
  }
  return stored;
}

function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Starts a local OAuth2 + PKCE loopback flow for Google Calendar or Microsoft Outlook.
 * Requires GOOGLE_CLIENT_ID (and optional GOOGLE_CLIENT_SECRET) or MICROSOFT_CLIENT_ID in .env.
 */
export async function connectOAuthCalendar(
  db: SqliteDb,
  provider: CalendarProvider
): Promise<CalendarConnection> {
  const clientId =
    provider === 'google' ? process.env.GOOGLE_CLIENT_ID : process.env.MICROSOFT_CLIENT_ID;
  const clientSecret =
    provider === 'google' ? process.env.GOOGLE_CLIENT_SECRET : undefined;

  if (!clientId) {
    const envVar = provider === 'google' ? 'GOOGLE_CLIENT_ID' : 'MICROSOFT_CLIENT_ID';
    throw new Error(
      `${provider === 'google' ? 'Google Calendar' : 'Outlook'} OAuth is not configured. Set ${envVar} in .env to enable cloud calendar sync.`
    );
  }

  const codeVerifier = base64Url(crypto.randomBytes(32));
  const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());
  const state = crypto.randomBytes(16).toString('hex');

  const { code, redirectUri } = await waitForOAuthLoopback((port) => {
    const redirect = `http://127.0.0.1:${port}/oauth/callback`;
    const authUrl =
      provider === 'google'
        ? new URL('https://accounts.google.com/o/oauth2/v2/auth')
        : new URL('https://login.microsoftonline.com/common/oauth2/v2.0/authorize');

    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirect);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');

    if (provider === 'google') {
      authUrl.searchParams.set(
        'scope',
        'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email'
      );
      authUrl.searchParams.set('access_type', 'offline');
      authUrl.searchParams.set('prompt', 'consent');
    } else {
      authUrl.searchParams.set('scope', 'offline_access Calendars.ReadWrite User.Read');
    }

    void shell.openExternal(authUrl.toString());
    return state;
  });

  const tokenUrl =
    provider === 'google'
      ? 'https://oauth2.googleapis.com/token'
      : 'https://login.microsoftonline.com/common/oauth2/v2.0/token';

  const body = new URLSearchParams({
    client_id: clientId,
    code,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
    code_verifier: codeVerifier,
  });
  if (clientSecret) body.set('client_secret', clientSecret);

  const tokenResp = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!tokenResp.ok) {
    throw new Error(`OAuth token exchange failed (${tokenResp.status})`);
  }

  const tokenJson = (await tokenResp.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };

  const accountEmail = await fetchAccountEmail(provider, tokenJson.access_token);
  const expiresAt = tokenJson.expires_in
    ? new Date(Date.now() + tokenJson.expires_in * 1000).toISOString()
    : null;

  const repo = new CalendarRepository(db);
  return repo.saveConnection({
    provider,
    accountEmail,
    accessTokenEnc: encryptToken(tokenJson.access_token),
    refreshTokenEnc: tokenJson.refresh_token ? encryptToken(tokenJson.refresh_token) : null,
    tokenExpiresAt: expiresAt,
  });
}

/**
 * Pushes active tasks and reminders within a 90-day window to the connected provider.
 */
export async function syncCalendarConnection(
  db: SqliteDb,
  connectionId: string
): Promise<CalendarSyncResult> {
  const repo = new CalendarRepository(db);
  const conn = repo.getConnectionWithTokens(connectionId);
  if (!conn) throw new Error('Calendar connection not found');

  const accessToken = decryptToken(conn.accessTokenEnc);
  if (!accessToken) throw new Error('Missing OAuth access token');

  const rangeStart = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const rangeEnd = new Date(Date.now() + 90 * 86_400_000).toISOString();
  const items = repo
    .listItems(rangeStart, rangeEnd)
    .filter((i) => i.kind === 'task' || i.kind === 'reminder');

  let pushed = 0;
  let updated = 0;
  const errors: string[] = [];

  for (const item of items) {
    const localType = item.kind === 'reminder' ? 'reminder' : 'task';
    const existingMap = repo.getEventMapping(conn.id, localType, item.sourceId);

    try {
      if (conn.provider === 'google') {
        const eventBody = {
          summary: item.title,
          description: `Planora ${localType} (${item.status})`,
          start: { dateTime: new Date(item.startAt).toISOString() },
          end: {
            dateTime: new Date(
              Math.max(new Date(item.endAt).getTime(), new Date(item.startAt).getTime() + 1_800_000)
            ).toISOString(),
          },
        };

        const url = existingMap
          ? `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(existingMap.externalEventId)}`
          : 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

        const resp = await fetch(url, {
          method: existingMap ? 'PATCH' : 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(eventBody),
        });

        if (!resp.ok) {
          errors.push(`${item.title}: HTTP ${resp.status}`);
          continue;
        }
        const json = (await resp.json()) as { id: string };
        repo.saveEventMapping(conn.id, localType, item.sourceId, json.id);
        if (existingMap) updated += 1;
        else pushed += 1;
      } else {
        // Microsoft Graph Outlook Calendar
        const eventBody = {
          subject: item.title,
          body: { contentType: 'text', content: `Planora ${localType} (${item.status})` },
          start: { dateTime: new Date(item.startAt).toISOString(), timeZone: 'UTC' },
          end: {
            dateTime: new Date(
              Math.max(new Date(item.endAt).getTime(), new Date(item.startAt).getTime() + 1_800_000)
            ).toISOString(),
            timeZone: 'UTC',
          },
        };

        const url = existingMap
          ? `https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(existingMap.externalEventId)}`
          : 'https://graph.microsoft.com/v1.0/me/events';

        const resp = await fetch(url, {
          method: existingMap ? 'PATCH' : 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(eventBody),
        });

        if (!resp.ok) {
          errors.push(`${item.title}: HTTP ${resp.status}`);
          continue;
        }
        const json = (await resp.json()) as { id: string };
        repo.saveEventMapping(conn.id, localType, item.sourceId, json.id);
        if (existingMap) updated += 1;
        else pushed += 1;
      }
    } catch (err) {
      errors.push(`${item.title}: ${err instanceof Error ? err.message : 'Sync failed'}`);
    }
  }

  repo.markSynced(conn.id);
  return { connectionId: conn.id, provider: conn.provider, pushed, updated, errors };
}

async function fetchAccountEmail(
  provider: CalendarProvider,
  accessToken: string
): Promise<string | null> {
  try {
    const url =
      provider === 'google'
        ? 'https://www.googleapis.com/oauth2/v2/userinfo'
        : 'https://graph.microsoft.com/v1.0/me';
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { email?: string; mail?: string; userPrincipalName?: string };
    return json.email ?? json.mail ?? json.userPrincipalName ?? null;
  } catch {
    return null;
  }
}

function waitForOAuthLoopback(
  onListening: (port: number) => string
): Promise<{ code: string; redirectUri: string }> {
  return new Promise((resolve, reject) => {
    let expectedState = '';
    let port = 0;

    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
      if (reqUrl.pathname !== '/oauth/callback') {
        res.statusCode = 404;
        res.end();
        return;
      }
      const code = reqUrl.searchParams.get('code');
      const state = reqUrl.searchParams.get('state');
      const err = reqUrl.searchParams.get('error');

      if (err || !code || state !== expectedState) {
        res.statusCode = 400;
        res.end('<html><body><h3>Planora Calendar authorization cancelled or invalid.</h3></body></html>');
        server.close();
        reject(new Error(err ?? 'OAuth authorization cancelled'));
        return;
      }

      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html');
      res.end('<html><body><h3>Connected! You can return to Planora.</h3></body></html>');
      server.close();
      resolve({ code, redirectUri: `http://127.0.0.1:${port}/oauth/callback` });
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close();
        reject(new Error('Failed to start OAuth callback server'));
        return;
      }
      port = addr.port;
      expectedState = onListening(port);
    });

    setTimeout(() => {
      server.close();
      reject(new Error('OAuth authorization timed out'));
    }, 120_000);
  });
}
