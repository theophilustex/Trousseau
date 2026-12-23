import { FastifyInstance, FastifyReply } from 'fastify';
import { RecommendationService } from '../services/recommendations.js';

export async function recommendationRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate);

  fastify.get('/', async (request: any, reply: FastifyReply) => {
    const { occasion, targetDate, eventTag } = request.query as any;
    const recommendations = await RecommendationService.getRecommendations(request.user.id, {
      occasion,
      targetDate,
      eventTag
    });
    return reply.send({ recommendations });
  });

  // Multi-day upcoming outfit plan for travel / offline caching
  fastify.get('/upcoming', async (request: any, reply: FastifyReply) => {
    const rawDays = Number((request.query as any)?.days);
    const days = Number.isFinite(rawDays) && rawDays > 0 ? Math.min(30, Math.max(1, Math.floor(rawDays))) : 7;
    const plan = await RecommendationService.getUpcomingPlan(request.user.id, days);
    return reply.send({
      days,
      generatedAt: new Date().toISOString(),
      plan
    });
  });
}
