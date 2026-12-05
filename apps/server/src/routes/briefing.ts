import { FastifyInstance, FastifyReply } from 'fastify';
import { BriefingService } from '../services/briefing.js';

export async function briefingRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate);

  // Get morning daily briefing for today
  fastify.get('/today', async (request: any, reply: FastifyReply) => {
    const briefing = await BriefingService.getDailyBriefing(request.user.id);
    return reply.send({ briefing });
  });
}
