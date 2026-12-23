import { Response } from 'express';
import prisma from '../lib/prisma.js';
import { AuthRequest } from '../middleware/auth.middleware.js';
import {
  buildGoogleConnectUrl,
  handleGoogleOAuthCallback,
} from '../services/googleIntegration.service.js';

function getPrimaryFrontendUrl(): string {
  const configured = (process.env.FRONTEND_URL ?? '')
    .split(',')
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return configured[0] || 'http://localhost:3000';
}

export async function listUserIntegrations(req: AuthRequest, res: Response) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const integrations = await prisma.userIntegration.findMany({
      where: { userId },
      select: {
        provider: true,
        email: true,
        scope: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return res.json({ integrations });
  } catch (err) {
    console.error('listUserIntegrations error:', err);
    return res.status(500).json({ error: 'Failed to load integrations' });
  }
}

export async function connectGoogleIntegration(req: AuthRequest, res: Response) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const url = buildGoogleConnectUrl(userId);
    return res.json({ url });
  } catch (err) {
    console.error('connectGoogleIntegration error:', err);
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to start Google OAuth',
    });
  }
}

export async function googleOAuthCallback(req: AuthRequest, res: Response) {
  const frontendBase = getPrimaryFrontendUrl();
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const oauthError = typeof req.query.error === 'string' ? req.query.error : '';

  if (oauthError) {
    return res.redirect(
      `${frontendBase}/integrations?error=${encodeURIComponent(oauthError)}`,
    );
  }

  if (!code || !state) {
    return res.redirect(
      `${frontendBase}/integrations?error=${encodeURIComponent('Missing OAuth code or state')}`,
    );
  }

  try {
    await handleGoogleOAuthCallback(code, state);
    return res.redirect(`${frontendBase}/integrations?connected=gmail`);
  } catch (err) {
    console.error('googleOAuthCallback error:', err);
    const message =
      err instanceof Error ? err.message : 'Failed to connect Gmail';
    return res.redirect(
      `${frontendBase}/integrations?error=${encodeURIComponent(message)}`,
    );
  }
}

export async function disconnectIntegration(req: AuthRequest, res: Response) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const provider = String(req.params.provider || '').toLowerCase();
    if (!provider) {
      return res.status(400).json({ error: 'Provider is required' });
    }

    await prisma.userIntegration.deleteMany({
      where: { userId, provider },
    });

    return res.json({ success: true, provider });
  } catch (err) {
    console.error('disconnectIntegration error:', err);
    return res.status(500).json({ error: 'Failed to disconnect integration' });
  }
}
