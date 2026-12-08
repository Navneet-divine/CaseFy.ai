import express from 'express';
import {
  chatHandler,
  getAvailableModels,
  getConversations,
  getConversationById,
  deleteConversation,
  renameConversation,
  togglePinConversation,
} from '../controllers/chat.controller.js';
import { isAuthenticated } from '../middleware/auth.middleware.js';

const router = express.Router();

// All chat and conversation operations require authentication
router.use(isAuthenticated);

// Chat completions & streaming
router.post('/', chatHandler);
router.get('/models', getAvailableModels);

// Conversation management
router.get('/conversations', getConversations);
router.get('/conversations/:id', getConversationById);
router.delete('/conversations/:id', deleteConversation);
router.patch('/conversations/:id', renameConversation);
router.patch('/conversations/:id/pin', togglePinConversation);

export default router;
