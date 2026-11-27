import { Router } from 'express';
import messageRoutes from '../modules/message/message.routes';
import webhookRoutes from '../modules/webhook/webhook.routes';
import healthRoutes from '../modules/health/health.routes';

const router = Router();

router.use(healthRoutes);
router.use('/api/v1', messageRoutes);
router.use('/api/v1', webhookRoutes);

export default router;
