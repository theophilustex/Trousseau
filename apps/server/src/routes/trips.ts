import { FastifyInstance, FastifyReply } from 'fastify';
import { CreateTripSchema, UpdateTripSchema } from '@trousseau/shared';
import { TripService } from '../services/trips.js';

export async function tripRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate);

  // List all user trips
  fastify.get('/', async (request: any, reply: FastifyReply) => {
    const trips = await TripService.list(request.user.id);
    return reply.send({ trips });
  });

  // Generate smart capsule recommendation
  fastify.post('/generate-capsule', async (request: any, reply: FastifyReply) => {
    const { durationDays, occasion } = (request.body || {}) as any;
    const recommendation = await TripService.generateCapsule(
      request.user.id,
      Number(durationDays) || 3,
      occasion
    );
    return reply.send({ recommendation });
  });

  // Get single trip
  fastify.get('/:id', async (request: any, reply: FastifyReply) => {
    const trip = await TripService.getById(request.user.id, request.params.id);
    if (!trip) return reply.status(404).send({ error: 'Trip not found' });
    return reply.send({ trip });
  });

  // Create new trip
  fastify.post('/', async (request: any, reply: FastifyReply) => {
    const input = CreateTripSchema.parse(request.body);
    const trip = await TripService.create(request.user.id, input);
    return reply.status(201).send({ trip });
  });

  // Update trip (items, packed status, details)
  fastify.patch('/:id', async (request: any, reply: FastifyReply) => {
    const input = UpdateTripSchema.parse(request.body);
    const trip = await TripService.update(request.user.id, request.params.id, input);
    return reply.send({ trip });
  });

  // Delete trip
  fastify.delete('/:id', async (request: any, reply: FastifyReply) => {
    const success = await TripService.delete(request.user.id, request.params.id);
    if (!success) return reply.status(404).send({ error: 'Trip not found' });
    return reply.send({ success: true });
  });
}
