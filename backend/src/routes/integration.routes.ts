import express from 'express';
import {
  connectGoogleIntegration,
  disconnectIntegration,
  googleOAuthCallback,
  listUserIntegrations,
} from '../controllers/integration.controller.js';
import { isAuthenticated } from '../middleware/auth.middleware.js';

const router = express.Router();

// Google redirects here directly; verified via HMAC-signed state
router.get('/google/callback', googleOAuthCallback);

// Authenticated user integration endpoints
router.get('/', isAuthenticated, listUserIntegrations);
router.get('/google/connect', isAuthenticated, connectGoogleIntegration);
router.delete('/:provider', isAuthenticated, disconnectIntegration);

export default router;
