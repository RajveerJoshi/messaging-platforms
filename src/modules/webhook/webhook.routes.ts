import { Router } from 'express';
import { webhookController } from './webhook.controller';

const router = Router();

router.post('/webhooks/provider', webhookController);

export default router;
