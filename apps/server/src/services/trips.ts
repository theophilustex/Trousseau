import { eq, and, desc } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { db } from '../db/index.js';
import { trips } from '../db/schema.js';
import {
  type Trip,
  type CreateTripInput,
  type UpdateTripInput,
  type TripCapsuleRecommendation,
  type ClothingItem
} from '@trousseau/shared';
import { ClothingItemService } from './items.js';

export class TripService {
  static async formatTrip(row: typeof trips.$inferSelect, userId: string): Promise<Trip> {
    const itemIds: string[] = JSON.parse(row.itemIds || '[]');
    const packedItemIds: string[] = JSON.parse(row.packedItemIds || '[]');
    const items = await ClothingItemService.getByIds(userId, itemIds);

    return {
      id: row.id,
      userId: row.userId,
      name: row.name,
      destination: row.destination,
      startDate: row.startDate,
      endDate: row.endDate,
      itemIds,
      items,
      packedItemIds,
      notes: row.notes,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  static async list(userId: string): Promise<Trip[]> {
    const rows = db.select()
      .from(trips)
      .where(eq(trips.userId, userId))
      .orderBy(desc(trips.startDate))
      .all();

    return Promise.all(rows.map(r => this.formatTrip(r, userId)));
  }

  static async getById(userId: string, id: string): Promise<Trip | null> {
    const row = db.select()
      .from(trips)
      .where(and(eq(trips.id, id), eq(trips.userId, userId)))
      .get();

    if (!row) return null;
    return this.formatTrip(row, userId);
  }

  static async create(userId: string, input: CreateTripInput): Promise<Trip> {
    const id = nanoid();
    const now = new Date().toISOString();

    const newRow = {
      id,
      userId,
      name: input.name,
      destination: input.destination,
      startDate: input.startDate,
      endDate: input.endDate,
      itemIds: JSON.stringify(input.itemIds ?? []),
      packedItemIds: JSON.stringify(input.packedItemIds ?? []),
      notes: input.notes ?? null,
      createdAt: now,
      updatedAt: now
    };

    db.insert(trips).values(newRow as any).run();
    const created = await this.getById(userId, id);
    if (!created) throw new Error('Failed to create trip');
    return created;
  }

  static async update(userId: string, id: string, input: UpdateTripInput): Promise<Trip> {
    const existing = await this.getById(userId, id);
    if (!existing) throw new Error('Trip not found');

    const now = new Date().toISOString();
    const updateData: any = { updatedAt: now };

    if (input.name !== undefined) updateData.name = input.name;
    if (input.destination !== undefined) updateData.destination = input.destination;
    if (input.startDate !== undefined) updateData.startDate = input.startDate;
    if (input.endDate !== undefined) updateData.endDate = input.endDate;
    if (input.itemIds !== undefined) updateData.itemIds = JSON.stringify(input.itemIds);
    if (input.packedItemIds !== undefined) updateData.packedItemIds = JSON.stringify(input.packedItemIds);
    if (input.notes !== undefined) updateData.notes = input.notes ?? null;

    db.update(trips)
      .set(updateData)
      .where(and(eq(trips.id, id), eq(trips.userId, userId)))
      .run();

    return (await this.getById(userId, id))!;
  }

  static async delete(userId: string, id: string): Promise<boolean> {
    const res = db.delete(trips)
      .where(and(eq(trips.id, id), eq(trips.userId, userId)))
      .run();

    return res.changes > 0;
  }

  /**
   * Smart Capsule Minimizer:
   * Selects a minimal, high-versatility capsule for a trip of given duration.
   * Also identifies any items that need washing prior to departure.
   */
  static async generateCapsule(
    userId: string,
    durationDays: number,
    occasion?: string
  ): Promise<TripCapsuleRecommendation> {
    const allItems = await ClothingItemService.list(userId);

    // Target counts based on trip length
    const days = Math.max(1, durationDays);
    const topCount = Math.min(Math.max(2, Math.ceil(days * 0.75)), 6);
    const bottomCount = Math.min(Math.max(2, Math.ceil(days * 0.4)), 4);
    const outerCount = days > 2 ? 2 : 1;
    const footwearCount = days > 3 ? 2 : 1;
    const accessoryCount = 1;

    // Split items by category
    const byCategory = (cat: string) => allItems.filter(i => i.category === cat);

    const tops = byCategory('tops');
    const bottoms = byCategory('bottoms');
    const outerwear = byCategory('outerwear');
    const footwear = byCategory('footwear');
    const accessories = byCategory('accessories');

    // Helper: sort candidate items (prioritize versatile all_season, higher lifetime wears / favorite)
    const scoreCandidate = (i: ClothingItem) => {
      let score = 50;
      if (i.season === 'all_season') score += 15;
      if (occasion && (i.tags || []).includes(occasion)) score += 20;
      score += Math.min(i.totalLifetimeWears, 20);
      return score;
    };

    const pickCategoryItems = (items: ClothingItem[], targetCount: number) => {
      return [...items].sort((a, b) => scoreCandidate(b) - scoreCandidate(a)).slice(0, targetCount);
    };

    const recommendedItems: ClothingItem[] = [
      ...pickCategoryItems(tops, topCount),
      ...pickCategoryItems(bottoms, bottomCount),
      ...pickCategoryItems(outerwear, outerCount),
      ...pickCategoryItems(footwear, footwearCount),
      ...pickCategoryItems(accessories, accessoryCount)
    ];

    // Check which recommended items currently need wash
    const dirtyItems = recommendedItems.filter(
      item => item.status === 'needs_wash' || item.wearsSinceWash >= item.maxWearsBeforeWash
    );

    const rationale = `Capsule designed for a ${days}-day trip with ${recommendedItems.length} versatile pieces (${topCount} tops, ${bottomCount} bottoms, ${outerCount} outerwear, ${footwearCount} footwear) capable of generating ${topCount * bottomCount} look variations.`;

    return {
      tripDurationDays: days,
      recommendedItems,
      dirtyItemCount: dirtyItems.length,
      dirtyItems,
      rationale
    };
  }
}
