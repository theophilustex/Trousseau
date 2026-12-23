import { FastifyInstance, FastifyReply } from 'fastify';
import { CreateWearLogSchema, ConfirmWearLogSchema } from '@trousseau/shared';
import { WearLogService } from '../services/wear-logs.js';

export async function wearLogRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate);

  // History list
  fastify.get('/', async (request: any, reply: FastifyReply) => {
    const limit = request.query.limit ? Number(request.query.limit) : 50;
    const logs = await WearLogService.list(request.user.id, limit);
    return reply.send({ logs });
  });

  // Today's logs / plans (supports multiple outfits per day; keeps `log` for backwards compatibility)
  fastify.get('/today', async (request: any, reply: FastifyReply) => {
    const today = new Date().toISOString().split('T')[0];
    const logs = await WearLogService.getAllByDate(request.user.id, today);
    return reply.send({ log: logs[0] ?? null, logs, date: today });
  });

  // Create or plan a wear log
  fastify.post('/', async (request: any, reply: FastifyReply) => {
    const input = CreateWearLogSchema.parse(request.body);
    const log = await WearLogService.create(request.user.id, input);
    return reply.status(201).send({ log });
  });

  // Mobile check-in confirmation
  fastify.post('/:id/confirm', async (request: any, reply: FastifyReply) => {
    const input = ConfirmWearLogSchema.parse(request.body);
    const log = await WearLogService.confirmWear(request.user.id, request.params.id, input);
    return reply.send({ log });
  });

  // Update notes or details
  fastify.patch('/:id', async (request: any, reply: FastifyReply) => {
    const log = await WearLogService.update(request.user.id, request.params.id, request.body as any);
    return reply.send({ log });
  });

  // Remove a wear log slot (e.g. extra outfit planned for a day)
  fastify.delete('/:id', async (request: any, reply: FastifyReply) => {
    const deleted = await WearLogService.delete(request.user.id, request.params.id);
    if (!deleted) {
      return reply.status(404).send({ error: 'Wear log not found' });
    }
    return reply.send({ success: true });
  });
}
