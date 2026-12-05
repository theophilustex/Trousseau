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
}
