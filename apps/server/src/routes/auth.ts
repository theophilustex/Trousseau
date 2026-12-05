import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import {
  RegisterInputSchema,
  LoginInputSchema,
  ChangePasswordInputSchema,
  ForgotPasswordInputSchema,
  ResetPasswordInputSchema
} from '@trousseau/shared';
import { AuthService } from '../services/auth.js';

export async function authRoutes(fastify: FastifyInstance) {
  fastify.post('/register', async (request: FastifyRequest, reply: FastifyReply) => {
    const input = RegisterInputSchema.parse(request.body);
    const user = await AuthService.register(input);
    const token = fastify.jwt.sign({ id: user.id, username: user.username, isAdmin: user.isAdmin });
    return reply.status(201).send({ token, user });
  });

  fastify.post('/login', async (request: FastifyRequest, reply: FastifyReply) => {
    const input = LoginInputSchema.parse(request.body);
    const user = await AuthService.login(input);
    const token = fastify.jwt.sign({ id: user.id, username: user.username, isAdmin: user.isAdmin });
    return reply.send({ token, user });
  });

  fastify.get('/me', {
    preHandler: [fastify.authenticate]
  }, async (request: any, reply: FastifyReply) => {
    const user = await AuthService.getUserById(request.user.id);
    if (!user) return reply.status(404).send({ error: 'User not found' });
    return reply.send({ user });
  });

  fastify.patch('/location', {
    preHandler: [fastify.authenticate]
  }, async (request: any, reply: FastifyReply) => {
    const { city, lat, lon } = request.body as any;
    const user = await AuthService.updateLocation(request.user.id, city, lat, lon);
    return reply.send({ user });
  });

  fastify.post('/change-password', {
    preHandler: [fastify.authenticate]
  }, async (request: any, reply: FastifyReply) => {
    const input = ChangePasswordInputSchema.parse(request.body);
    await AuthService.changePassword(request.user.id, input.currentPassword, input.newPassword);
    return reply.send({ success: true, message: 'Password updated successfully' });
  });

  fastify.post('/forgot-password', async (request: FastifyRequest, reply: FastifyReply) => {
    const input = ForgotPasswordInputSchema.parse(request.body);
    const result = await AuthService.requestPasswordReset(input.usernameOrEmail);
    return reply.send({
      ...result,
      message:
        'If that account exists, a password reset code has been generated in the server logs. Ask your administrator for the code (or to reset your password directly).'
    });
  });

  fastify.post('/reset-password', async (request: FastifyRequest, reply: FastifyReply) => {
    const input = ResetPasswordInputSchema.parse(request.body);
    await AuthService.resetPasswordWithCode(input.usernameOrEmail, input.resetCode, input.newPassword);
    return reply.send({ success: true, message: 'Password has been reset successfully. You can now sign in.' });
  });
}
