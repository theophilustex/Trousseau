import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { ZodError } from 'zod';

import { storagePaths } from './db/index.js';
import { runMigrations } from './db/migrate.js';
import { authRoutes } from './routes/auth.js';
import { itemRoutes } from './routes/items.js';
import { outfitRoutes } from './routes/outfits.js';
import { wearLogRoutes } from './routes/wear-logs.js';
import { socialRoutes } from './routes/social.js';
import { weatherRoutes } from './routes/weather.js';
import { recommendationRoutes } from './routes/recommendations.js';
import { backupRoutes } from './routes/backup.js';
import { tripRoutes } from './routes/trips.js';
import { briefingRoutes } from './routes/briefing.js';
import { adminRoutes } from './routes/admin.js';
import { AuthService } from './services/auth.js';
import { ServerLogService } from './services/logger.js';

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: any, reply: any) => Promise<void>;
    requireAdmin: (request: any, reply: any) => Promise<void>;
  }
}

dotenv.config();

// Ensure database schema is migrated
runMigrations();

const server = Fastify({
  logger: process.env.NODE_ENV !== 'test',
  bodyLimit: 50 * 1024 * 1024 // 50MB for backups and photo uploads
});

// Global Friendly Error Handler — logs every error to persistent server logs
server.setErrorHandler((error: any, request, reply) => {
  const userId = (request as any).user?.id ?? null;
  const reqContext = {
    method: request.method,
    url: request.url,
    ip: request.ip,
    userAgent: request.headers['user-agent']
  };

  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    const field = firstIssue?.path.join('.') || 'input';
    const message = firstIssue?.message || 'Invalid input';
    const formatted = `${field}: ${message}`;
    ServerLogService.warn('validation', `Validation error on ${request.method} ${request.url}: ${formatted}`, {
      ...reqContext,
      statusCode: 400,
      issues: error.issues
    }, userId);
    return reply.status(400).send({
      error: formatted,
      details: error.issues
    });
  }

  if (error.statusCode && error.statusCode < 500) {
    ServerLogService.warn('http', `Client error (${error.statusCode}) on ${request.method} ${request.url}: ${error.message}`, {
      ...reqContext,
      statusCode: error.statusCode
    }, userId);
    return reply.status(error.statusCode).send({ error: error.message });
  }

  // Handle common business logic errors (e.g. unique constraint, invalid login, reset code)
  const msg = error.message || '';
  if (
    msg.includes('already exists') ||
    msg.includes('Invalid credentials') ||
    msg.includes('Invalid username/email or password') ||
    msg.includes('Current password is incorrect') ||
    msg.includes('Invalid or already used reset code') ||
    msg.includes('Invalid reset code') ||
    msg.includes('Reset code has expired') ||
    msg.includes('cannot remove your own admin') ||
    msg.includes('Cannot remove admin privileges') ||
    msg.includes('not found')
  ) {
    const statusCode =
      msg.includes('Invalid credentials') || msg.includes('Invalid username/email or password')
        ? 401
        : msg.includes('not found')
        ? 404
        : 400;
    ServerLogService.warn('http', `Request rejected (${statusCode}) on ${request.method} ${request.url}: ${msg}`, {
      ...reqContext,
      statusCode
    }, userId);
    return reply.status(statusCode).send({ error: msg });
  }

  server.log.error(error);
  const statusCode = error.statusCode || 500;
  ServerLogService.error('error', `Server error (${statusCode}) on ${request.method} ${request.url}: ${error.message || 'An unexpected error occurred'}`, {
    ...reqContext,
    statusCode,
    code: error.code,
    stack: error.stack
  }, userId);
  return reply.status(statusCode).send({
    error: error.message || 'An unexpected error occurred'
  });
});

// CORS support for web and mobile clients
await server.register(cors, {
  origin: true,
  credentials: true
});

// Handle empty JSON bodies gracefully for DELETE and bodyless POST requests (e.g. /wash)
server.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
  if (!body || (typeof body === 'string' && body.trim() === '')) {
    done(null, undefined);
    return;
  }
  try {
    done(null, JSON.parse(body));
  } catch (err: any) {
    err.statusCode = 400;
    done(err, undefined);
  }
});

// JWT Authentication
const JWT_SECRET = process.env.JWT_SECRET || 'trousseau_dev_secret_key_change_in_production';
await server.register(jwt, {
  secret: JWT_SECRET
});

// Decorate fastify with auth guard
server.decorate('authenticate', async (request: any, reply: any) => {
  try {
    await request.jwtVerify();
  } catch (err: any) {
    ServerLogService.warn('auth', `Unauthorized request to ${request.method} ${request.url}`, {
      method: request.method,
      url: request.url,
      ip: request.ip,
      reason: err?.message || 'Missing or invalid token'
    });
    return reply.status(401).send({ error: 'Unauthorized: authentication token required' });
  }
});

// Decorate fastify with admin guard (verifies current DB admin status)
server.decorate('requireAdmin', async (request: any, reply: any) => {
  try {
    await request.jwtVerify();
  } catch (err: any) {
    ServerLogService.warn('auth', `Unauthorized admin request to ${request.method} ${request.url}`, {
      method: request.method,
      url: request.url,
      ip: request.ip,
      reason: err?.message || 'Missing or invalid token'
    });
    return reply.status(401).send({ error: 'Unauthorized: authentication token required' });
  }

  const user = await AuthService.getUserById(request.user.id);
  if (!user || !user.isAdmin) {
    ServerLogService.warn('admin', `Forbidden admin access attempt by "${request.user?.username || request.user?.id}" to ${request.method} ${request.url}`, {
      method: request.method,
      url: request.url,
      ip: request.ip
    }, request.user?.id ?? null);
    return reply.status(403).send({ error: 'Forbidden: administrator privileges required' });
  }
});

// Multipart support for file uploads and zip import
await server.register(multipart, {
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB
  }
});

// Static file serving for photos and thumbnails
await server.register(fastifyStatic, {
  root: storagePaths.uploadsDir,
  prefix: '/uploads/'
});

// Register API Routes
await server.register(authRoutes, { prefix: '/api/auth' });
await server.register(itemRoutes, { prefix: '/api/items' });
await server.register(outfitRoutes, { prefix: '/api/outfits' });
await server.register(wearLogRoutes, { prefix: '/api/wear-logs' });
await server.register(socialRoutes, { prefix: '/api/social' });
await server.register(weatherRoutes, { prefix: '/api/weather' });
await server.register(recommendationRoutes, { prefix: '/api/recommendations' });
await server.register(backupRoutes, { prefix: '/api/backup' });
await server.register(tripRoutes, { prefix: '/api/trips' });
await server.register(briefingRoutes, { prefix: '/api/briefing' });
await server.register(adminRoutes, { prefix: '/api/admin' });

// Health Check
server.get('/api/health', async () => {
  return {
    status: 'ok',
    app: 'Trousseau',
    version: '0.1.0',
    timestamp: new Date().toISOString()
  };
});

// Serve compiled web frontend in production if available
const webDistPath = path.resolve(process.cwd(), '../web/dist');
const altWebDistPath = path.resolve(process.cwd(), 'web-dist');
const resolvedWebPath = fs.existsSync(altWebDistPath) ? altWebDistPath : fs.existsSync(webDistPath) ? webDistPath : null;

if (resolvedWebPath) {
  await server.register(fastifyStatic, {
    root: resolvedWebPath,
    prefix: '/',
    decorateReply: false
  });

  server.setNotFoundHandler((request, reply) => {
    if (request.raw.url && (request.raw.url.startsWith('/api') || request.raw.url.startsWith('/uploads'))) {
      ServerLogService.warn('http', `404 Not Found: ${request.method} ${request.raw.url}`, {
        method: request.method,
        url: request.raw.url,
        ip: request.ip,
        statusCode: 404
      });
      reply.status(404).send({ error: `Endpoint not found: ${request.method} ${request.raw.url}` });
    } else {
      reply.sendFile('index.html', resolvedWebPath);
    }
  });
}

// Start server
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 4000;
const HOST = process.env.HOST || '0.0.0.0';

try {
  await server.listen({ port: PORT, host: HOST });
  ServerLogService.info('system', `Trousseau server started on http://${HOST}:${PORT}`, { host: HOST, port: PORT });
  console.log(`Trousseau server is running at http://${HOST}:${PORT}`);
} catch (err: any) {
  ServerLogService.error('system', `Server failed to start: ${err?.message || err}`, { stack: err?.stack });
  server.log.error(err);
  process.exit(1);
}

export default server;
