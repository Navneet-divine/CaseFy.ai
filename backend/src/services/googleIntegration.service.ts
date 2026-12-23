import crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import prisma from '../lib/prisma.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';

const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/userinfo.email',
];

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

function getStateSigningSecret(): string {
  return (
    process.env.INTEGRATION_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    'casefy-fallback-dev-secret-change-me'
  );
}

function createGoogleOAuthClient(): OAuth2Client {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ||
    'http://localhost:5001/api/integrations/google/callback';

  if (!clientId || !clientSecret) {
    throw new Error('GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is not configured');
  }

  return new OAuth2Client(clientId, clientSecret, redirectUri);
}

function signOAuthState(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      userId,
      nonce: crypto.randomBytes(12).toString('hex'),
      ts: Date.now(),
    }),
  ).toString('base64url');

  const sig = crypto
    .createHmac('sha256', getStateSigningSecret())
    .update(payload)
    .digest('base64url');

  return `${payload}.${sig}`;
}

function verifyOAuthState(state: string): { userId: string } {
  const [payload, sig] = state.split('.');
  if (!payload || !sig) {
    throw new Error('Invalid OAuth state parameter');
  }

  const expectedSig = crypto
    .createHmac('sha256', getStateSigningSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    throw new Error('OAuth state signature mismatch');
  }

  const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
    userId?: string;
    ts?: number;
  };

  if (!parsed.userId || !parsed.ts || Date.now() - parsed.ts > STATE_TTL_MS) {
    throw new Error('OAuth state expired; please try connecting again');
  }

  return { userId: parsed.userId };
}

export function buildGoogleConnectUrl(userId: string): string {
  const oauth2Client = createGoogleOAuthClient();
  const state = signOAuthState(userId);

  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: true,
    scope: GMAIL_SCOPES,
    state,
  });
}

export async function handleGoogleOAuthCallback(code: string, state: string) {
  const { userId } = verifyOAuthState(state);
  const oauth2Client = createGoogleOAuthClient();

  const { tokens } = await oauth2Client.getToken(code);
  if (!tokens.access_token) {
    throw new Error('Google did not return an access token');
  }

  // Fetch the connected Gmail address
  let connectedEmail: string | null = null;
  try {
    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (userInfoRes.ok) {
      const userInfo = (await userInfoRes.json()) as { email?: string };
      connectedEmail = userInfo.email ?? null;
    }
  } catch {
    // non-fatal if email lookup fails
  }

  const existing = await prisma.userIntegration.findUnique({
    where: { userId_provider: { userId, provider: 'gmail' } },
  });

  const encryptedAccessToken = encryptSecret(tokens.access_token);
  const encryptedRefreshToken = tokens.refresh_token
    ? encryptSecret(tokens.refresh_token)
    : existing?.refreshToken ?? null;

  const expiresAt = tokens.expiry_date ? new Date(tokens.expiry_date) : null;

  return prisma.userIntegration.upsert({
    where: { userId_provider: { userId, provider: 'gmail' } },
    create: {
      userId,
      provider: 'gmail',
      email: connectedEmail,
      accessToken: encryptedAccessToken,
      refreshToken: encryptedRefreshToken,
      expiresAt,
      scope: tokens.scope ?? GMAIL_SCOPES.join(' '),
    },
    update: {
      email: connectedEmail ?? existing?.email ?? null,
      accessToken: encryptedAccessToken,
      refreshToken: encryptedRefreshToken,
      expiresAt,
      scope: tokens.scope ?? existing?.scope ?? GMAIL_SCOPES.join(' '),
    },
  });
}

/**
 * Returns a valid (auto-refreshed if needed) Gmail OAuth access token for the user.
 */
export async function getValidGmailAccessToken(
  userId: string,
): Promise<{ accessToken: string; email: string | null }> {
  const integration = await prisma.userIntegration.findUnique({
    where: { userId_provider: { userId, provider: 'gmail' } },
  });

  if (!integration) {
    throw new Error('Gmail is not connected. Please connect Gmail in Integrations.');
  }

  const accessToken = decryptSecret(integration.accessToken);
  const isExpired =
    integration.expiresAt &&
    integration.expiresAt.getTime() <= Date.now() + 60_000;

  if (!isExpired) {
    return { accessToken, email: integration.email };
  }

  if (!integration.refreshToken) {
    throw new Error(
      'Gmail session expired and no refresh token was found. Please reconnect Gmail in Integrations.',
    );
  }

  const oauth2Client = createGoogleOAuthClient();
  oauth2Client.setCredentials({
    refresh_token: decryptSecret(integration.refreshToken),
  });

  const { credentials } = await oauth2Client.refreshAccessToken();
  if (!credentials.access_token) {
    throw new Error('Failed to refresh Gmail access token. Please reconnect Gmail.');
  }

  await prisma.userIntegration.update({
    where: { id: integration.id },
    data: {
      accessToken: encryptSecret(credentials.access_token),
      expiresAt: credentials.expiry_date ? new Date(credentials.expiry_date) : null,
    },
  });

  return { accessToken: credentials.access_token, email: integration.email };
}
