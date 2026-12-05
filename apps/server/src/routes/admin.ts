import { FastifyInstance, FastifyReply } from 'fastify';
import {
  AdminResetPasswordInputSchema,
  AdminUpdateRoleInputSchema,
  type ServerLogLevel
} from '@trousseau/shared';
import { AuthService } from '../services/auth.js';
import { ServerLogService } from '../services/logger.js';

export async function adminRoutes(fastify: FastifyInstance) {
  fastify.get('/users', {
    preHandler: [fastify.requireAdmin]
  }, async (_request: any, reply: FastifyReply) => {
    const users = await AuthService.listUsers();
    return reply.send({ users });
  });

  fastify.post('/users/:id/reset-password', {
    preHandler: [fastify.requireAdmin]
  }, async (request: any, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const input = AdminResetPasswordInputSchema.parse(request.body);
    const user = await AuthService.adminResetPassword(request.user.id, id, input.newPassword);
    return reply.send({ success: true, user, message: `Password reset for ${user.username}` });
  });

  fastify.patch('/users/:id/role', {
    preHandler: [fastify.requireAdmin]
  }, async (request: any, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const input = AdminUpdateRoleInputSchema.parse(request.body);
    const user = await AuthService.adminSetRole(request.user.id, id, input.isAdmin);
    return reply.send({ user });
  });

  fastify.get('/logs', {
    preHandler: [fastify.requireAdmin]
  }, async (request: any, reply: FastifyReply) => {
    const query = request.query as {
      level?: ServerLogLevel;
      category?: string;
      search?: string;
      limit?: string;
      offset?: string;
    };

    const result = ServerLogService.list({
      level: query.level && ['info', 'warn', 'error'].includes(query.level) ? query.level : undefined,
      category: query.category || undefined,
      search: query.search || undefined,
      limit: query.limit ? parseInt(query.limit, 10) : 100,
      offset: query.offset ? parseInt(query.offset, 10) : 0
    });

    return reply.send(result);
  });

  fastify.delete('/logs', {
    preHandler: [fastify.requireAdmin]
  }, async (request: any, reply: FastifyReply) => {
    ServerLogService.clear(request.user.id);
    return reply.send({ success: true });
  });
}
