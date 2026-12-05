import { nanoid } from 'nanoid';
import { desc, eq, and, like, or, sql } from 'drizzle-orm';
import { db, sqlite } from '../db/index.js';
import { serverLogs } from '../db/schema.js';
import type { ServerLog, ServerLogLevel } from '@trousseau/shared';

const MAX_STORED_LOGS = 2000;

export interface ListLogsOptions {
  level?: ServerLogLevel;
  category?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

export class ServerLogService {
  static log(
    level: ServerLogLevel,
    category: string,
    message: string,
    details?: Record<string, any>,
    userId?: string | null
  ): ServerLog {
    const id = nanoid();
    const createdAt = new Date().toISOString();
    const serializedDetails = details ? JSON.stringify(details) : null;

    try {
      db.insert(serverLogs)
        .values({
          id,
          level,
          category,
          message,
          details: serializedDetails,
          userId: userId ?? null,
          createdAt
        })
        .run();

      // Prune oldest logs periodically to bound DB size
      const countRow = sqlite.prepare(`SELECT COUNT(*) as count FROM server_logs`).get() as { count: number };
      if (countRow.count > MAX_STORED_LOGS + 200) {
        sqlite.prepare(`
          DELETE FROM server_logs
          WHERE id IN (
            SELECT id FROM server_logs
            ORDER BY created_at DESC
            LIMIT -1 OFFSET ?
          )
        `).run(MAX_STORED_LOGS);
      }
    } catch (err) {
      // Never throw from logger; fallback to stderr
      console.error('[ServerLogService] Failed to persist log entry:', err);
    }

    // Mirror to stdout/stderr for container/server logs (skip noisy info logs during vitest)
    if (process.env.NODE_ENV !== 'test' || level === 'error') {
      const prefix = `[${createdAt}] [${level.toUpperCase()}] [${category}]`;
      const detailSuffix = serializedDetails ? ` ${serializedDetails}` : '';
      if (level === 'error') {
        console.error(`${prefix} ${message}${detailSuffix}`);
      } else if (level === 'warn') {
        console.warn(`${prefix} ${message}${detailSuffix}`);
      } else {
        console.log(`${prefix} ${message}${detailSuffix}`);
      }
    }

    return {
      id,
      level,
      category,
      message,
      details: details ?? null,
      userId: userId ?? null,
      createdAt
    };
  }

  static info(category: string, message: string, details?: Record<string, any>, userId?: string | null) {
    return this.log('info', category, message, details, userId);
  }

  static warn(category: string, message: string, details?: Record<string, any>, userId?: string | null) {
    return this.log('warn', category, message, details, userId);
  }

  static error(category: string, message: string, details?: Record<string, any>, userId?: string | null) {
    return this.log('error', category, message, details, userId);
  }

  static list(options: ListLogsOptions = {}): { logs: ServerLog[]; total: number } {
    const conditions: any[] = [];

    if (options.level) {
      conditions.push(eq(serverLogs.level, options.level));
    }
    if (options.category) {
      conditions.push(eq(serverLogs.category, options.category));
    }
    if (options.search && options.search.trim()) {
      const pattern = `%${options.search.trim()}%`;
      conditions.push(
        or(
          like(serverLogs.message, pattern),
          like(serverLogs.category, pattern),
          like(serverLogs.details, pattern)
        )
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const limit = Math.min(Math.max(options.limit ?? 100, 1), 500);
    const offset = Math.max(options.offset ?? 0, 0);

    const rows = db
      .select()
      .from(serverLogs)
      .where(whereClause)
      .orderBy(desc(serverLogs.createdAt))
      .limit(limit)
      .offset(offset)
      .all();

    const totalRow = db
      .select({ count: sql<number>`count(*)` })
      .from(serverLogs)
      .where(whereClause)
      .get();

    const logs: ServerLog[] = rows.map((row) => {
      let parsedDetails: Record<string, any> | null = null;
      if (row.details) {
        try {
          parsedDetails = JSON.parse(row.details);
        } catch {
          parsedDetails = { raw: row.details };
        }
      }
      return {
        id: row.id,
        level: row.level as ServerLogLevel,
        category: row.category,
        message: row.message,
        details: parsedDetails,
        userId: row.userId,
        createdAt: row.createdAt
      };
    });

    return { logs, total: totalRow?.count ?? logs.length };
  }

  static clear(clearedByUserId?: string): void {
    db.delete(serverLogs).run();
    this.info('admin', 'Server logs cleared by administrator', {}, clearedByUserId ?? null);
  }
}
