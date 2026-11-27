import { Router } from 'express';
import {
  createMessageController,
  listMessagesController,
  getMessageController,
} from './message.controller';

const router = Router();

router.post('/messages', createMessageController);
router.get('/conversations/:conversationId/messages', listMessagesController);
router.get('/messages/:messageId', getMessageController);

export default router;
