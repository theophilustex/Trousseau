import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { nanoid } from 'nanoid';
import { eq, or, desc, and, isNull } from 'drizzle-orm';
import { db, sqlite } from '../db/index.js';
import { users, passwordResetTokens } from '../db/schema.js';
import { ServerLogService } from './logger.js';
import type { RegisterInput, LoginInput, User } from '@trousseau/shared';

function mapUser(row: typeof users.$inferSelect): User {
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    email: row.email ?? null,
    isAdmin: Boolean(row.isAdmin),
    locationCity: row.locationCity,
    locationLat: row.locationLat,
    locationLon: row.locationLon,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function hashResetCode(code: string): string {
  return crypto.createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
}

function generateResetCode(): string {
  // 8-character easy-to-read uppercase code (e.g. "A3F9-K2M8")
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += chars[bytes[i] % chars.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export class AuthService {
  static async register(input: RegisterInput): Promise<User> {
    const normalizedUsername = input.username.trim();
    const normalizedEmail = input.email && input.email.trim() !== '' ? input.email.trim().toLowerCase() : null;

    const existingUsername = db.select()
      .from(users)
      .where(eq(users.username, normalizedUsername))
      .get();

    if (existingUsername) {
      throw new Error('Username already exists');
    }

    if (normalizedEmail) {
      const existingEmail = db.select()
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .get();

      if (existingEmail) {
        throw new Error('Email already exists');
      }
    }

    // First registered user automatically becomes an admin
    const userCountRow = sqlite.prepare(`SELECT COUNT(*) as count FROM users`).get() as { count: number };
    const isAdmin = userCountRow.count === 0;

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(input.password, salt);
    const now = new Date().toISOString();
    const id = nanoid();

    const newUser = {
      id,
      username: normalizedUsername,
      passwordHash,
      displayName: input.displayName.trim(),
      email: normalizedEmail,
      isAdmin,
      locationCity: input.locationCity ?? null,
      locationLat: input.locationLat ?? null,
      locationLon: input.locationLon ?? null,
      createdAt: now,
      updatedAt: now
    };

    db.insert(users).values(newUser).run();

    ServerLogService.info('auth', `New account registered: ${normalizedUsername}`, {
      username: normalizedUsername,
      hasEmail: Boolean(normalizedEmail),
      isAdmin
    }, id);

    return {
      id: newUser.id,
      username: newUser.username,
      displayName: newUser.displayName,
      email: newUser.email,
      isAdmin: newUser.isAdmin,
      locationCity: newUser.locationCity,
      locationLat: newUser.locationLat,
      locationLon: newUser.locationLon,
      createdAt: newUser.createdAt,
      updatedAt: newUser.updatedAt
    };
  }

  static async login(input: LoginInput): Promise<User> {
    const identifier = input.usernameOrEmail.trim();
    const user = db.select()
      .from(users)
      .where(or(eq(users.username, identifier), eq(users.email, identifier.toLowerCase())))
      .get();

    if (!user) {
      ServerLogService.warn('auth', `Failed login attempt: unknown account "${identifier}"`, {
        usernameOrEmail: identifier
      });
      throw new Error('Invalid username/email or password');
    }

    const isValid = bcrypt.compareSync(input.password, user.passwordHash);
    if (!isValid) {
      ServerLogService.warn('auth', `Failed login attempt: wrong password for "${user.username}"`, {
        username: user.username
      }, user.id);
      throw new Error('Invalid username/email or password');
    }

    ServerLogService.info('auth', `User "${user.username}" signed in`, {
      username: user.username
    }, user.id);

    return mapUser(user);
  }

  static async getUserById(id: string): Promise<User | null> {
    const user = db.select().from(users).where(eq(users.id, id)).get();
    if (!user) return null;
    return mapUser(user);
  }

  static async listUsers(): Promise<User[]> {
    const rows = db.select().from(users).orderBy(desc(users.createdAt)).all();
    return rows.map(mapUser);
  }

  static async updateLocation(id: string, city?: string, lat?: number, lon?: number): Promise<User> {
    const now = new Date().toISOString();
    db.update(users)
      .set({
        locationCity: city ?? null,
        locationLat: lat ?? null,
        locationLon: lon ?? null,
        updatedAt: now
      })
      .where(eq(users.id, id))
      .run();

    const updated = await this.getUserById(id);
    if (!updated) throw new Error('User not found');
    return updated;
  }

  static async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = db.select().from(users).where(eq(users.id, userId)).get();
    if (!user) {
      throw new Error('User not found');
    }

    const isValid = bcrypt.compareSync(currentPassword, user.passwordHash);
    if (!isValid) {
      ServerLogService.warn('auth', `Failed password change: incorrect current password for "${user.username}"`, {
        username: user.username
      }, user.id);
      throw new Error('Current password is incorrect');
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(newPassword, salt);
    const now = new Date().toISOString();

    db.update(users)
      .set({ passwordHash, updatedAt: now })
      .where(eq(users.id, userId))
      .run();

    ServerLogService.info('auth', `User "${user.username}" changed their password`, {
      username: user.username
    }, user.id);
  }

  static async requestPasswordReset(usernameOrEmail: string): Promise<{ requested: boolean; expiresInMinutes: number }> {
    const identifier = usernameOrEmail.trim();
    const user = db.select()
      .from(users)
      .where(or(eq(users.username, identifier), eq(users.email, identifier.toLowerCase())))
      .get();

    const expiresInMinutes = 15;

    if (!user) {
      ServerLogService.warn('auth', `Password reset requested for unknown account "${identifier}"`, {
        usernameOrEmail: identifier
      });
      // Return generic response to avoid user enumeration
      return { requested: true, expiresInMinutes };
    }

    const code = generateResetCode();
    const tokenHash = hashResetCode(code);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + expiresInMinutes * 60 * 1000).toISOString();

    db.insert(passwordResetTokens).values({
      id: nanoid(),
      userId: user.id,
      tokenHash,
      expiresAt,
      usedAt: null,
      createdAt: now.toISOString()
    }).run();

    // Log the reset code in server logs so the self-hoster / admin can provide it to the user
    ServerLogService.warn('auth', `Password reset code generated for "${user.username}": ${code} (expires in ${expiresInMinutes} min)`, {
      username: user.username,
      resetCode: code,
      expiresAt
    }, user.id);

    return { requested: true, expiresInMinutes };
  }

  static async resetPasswordWithCode(usernameOrEmail: string, resetCode: string, newPassword: string): Promise<void> {
    const identifier = usernameOrEmail.trim();
    const user = db.select()
      .from(users)
      .where(or(eq(users.username, identifier), eq(users.email, identifier.toLowerCase())))
      .get();

    if (!user) {
      ServerLogService.warn('auth', `Failed password reset: unknown account "${identifier}"`, {
        usernameOrEmail: identifier
      });
      throw new Error('Invalid reset code or account');
    }

    const hashedCode = hashResetCode(resetCode);
    const tokenRow = db.select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.userId, user.id),
          eq(passwordResetTokens.tokenHash, hashedCode),
          isNull(passwordResetTokens.usedAt)
        )
      )
      .orderBy(desc(passwordResetTokens.createdAt))
      .get();

    if (!tokenRow) {
      ServerLogService.warn('auth', `Failed password reset: invalid or already used code for "${user.username}"`, {
        username: user.username
      }, user.id);
      throw new Error('Invalid or already used reset code');
    }

    if (new Date(tokenRow.expiresAt).getTime() < Date.now()) {
      ServerLogService.warn('auth', `Failed password reset: expired code for "${user.username}"`, {
        username: user.username
      }, user.id);
      throw new Error('Reset code has expired. Please request a new one.');
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(newPassword, salt);
    const now = new Date().toISOString();

    db.update(users)
      .set({ passwordHash, updatedAt: now })
      .where(eq(users.id, user.id))
      .run();

    db.update(passwordResetTokens)
      .set({ usedAt: now })
      .where(eq(passwordResetTokens.id, tokenRow.id))
      .run();

    ServerLogService.info('auth', `Password reset completed via reset code for "${user.username}"`, {
      username: user.username
    }, user.id);
  }

  static async adminResetPassword(adminUserId: string, targetUserId: string, newPassword: string): Promise<User> {
    const targetUser = db.select().from(users).where(eq(users.id, targetUserId)).get();
    if (!targetUser) {
      throw new Error('User not found');
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(newPassword, salt);
    const now = new Date().toISOString();

    db.update(users)
      .set({ passwordHash, updatedAt: now })
      .where(eq(users.id, targetUserId))
      .run();

    ServerLogService.info('admin', `Admin reset password for user "${targetUser.username}"`, {
      adminUserId,
      targetUserId,
      targetUsername: targetUser.username
    }, adminUserId);

    const updated = await this.getUserById(targetUserId);
    if (!updated) throw new Error('User not found');
    return updated;
  }

  static async adminSetRole(adminUserId: string, targetUserId: string, isAdmin: boolean): Promise<User> {
    const targetUser = db.select().from(users).where(eq(users.id, targetUserId)).get();
    if (!targetUser) {
      throw new Error('User not found');
    }

    if (adminUserId === targetUserId && !isAdmin) {
      throw new Error('You cannot remove your own admin privileges');
    }

    if (!isAdmin && targetUser.isAdmin) {
      const adminCountRow = sqlite.prepare(`SELECT COUNT(*) as count FROM users WHERE is_admin = 1`).get() as { count: number };
      if (adminCountRow.count <= 1) {
        throw new Error('Cannot remove admin privileges from the last admin user');
      }
    }

    const now = new Date().toISOString();
    db.update(users)
      .set({ isAdmin, updatedAt: now })
      .where(eq(users.id, targetUserId))
      .run();

    ServerLogService.info('admin', `Admin ${isAdmin ? 'granted' : 'revoked'} admin privileges for "${targetUser.username}"`, {
      adminUserId,
      targetUserId,
      targetUsername: targetUser.username,
      isAdmin
    }, adminUserId);

    const updated = await this.getUserById(targetUserId);
    if (!updated) throw new Error('User not found');
    return updated;
  }
}
