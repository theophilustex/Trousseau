import {
  type Outfit,
  type OutfitRecommendation,
  type UpcomingDayPlan,
  type WeatherForecast,
  type Occasion
} from '@trousseau/shared';
import { OutfitService } from './outfits.js';
import { ClothingItemService } from './items.js';
import { WeatherService } from './weather.js';
import { AuthService } from './auth.js';
import { WearLogService } from './wear-logs.js';

export class RecommendationService {
  /**
   * Generates weather-aware, diversity-optimized outfit recommendations.
   */
  static async getRecommendations(
    userId: string,
    options: {
      occasion?: Occasion;
      eventTag?: string;
      targetDate?: string;
    } = {}
  ): Promise<OutfitRecommendation[]> {
    const user = await AuthService.getUserById(userId);
    const targetDate = options.targetDate || new Date().toISOString().split('T')[0];

    // 1. Get weather forecast
    const forecast = await WeatherService.getForecast(
      user?.locationLat ?? 40.7128,
      user?.locationLon ?? -74.0060,
      user?.locationCity ?? 'Local'
    );

    // 2. Fetch all user outfits with populated items
    const allOutfits = await OutfitService.list(userId);
    if (allOutfits.length === 0) {
      return [];
    }

    // Fetch recent wear logs to power "Don't Repeat" context safeguards
    const recentLogs = await WearLogService.list(userId, 30);

    const scoredOutfits: OutfitRecommendation[] = [];
    const nowMs = new Date(targetDate).getTime();

    for (const outfit of allOutfits) {
      const items = outfit.items || [];
      if (items.length === 0) continue;

      // 3. Cleanliness Gate: Strictly check if any item is dirty
      let isClean = true;
      let dirtyItemName = '';
      for (const item of items) {
        if (
          item.status === 'needs_wash' ||
          item.status === 'in_laundry' ||
          item.status === 'dry_cleaning' ||
          item.wearsSinceWash >= item.maxWearsBeforeWash
        ) {
          isClean = false;
          dirtyItemName = item.name;
          break;
        }
      }

      if (!isClean) {
        // Skip dirty outfits entirely from active recommendation
        continue;
      }

      let weatherScore = 50; // base score
      let weatherReasons: string[] = [];

      // 4. Weather Analysis
      const temp = forecast.tempCurrentC;
      const isRaining = forecast.isRaining;

      let hasOuterwear = items.some(i => i.category === 'outerwear');

      // Temperature guidelines
      if (temp < 12) {
        if (hasOuterwear) {
          weatherScore += 25;
          weatherReasons.push('includes warm outerwear for cold weather');
        } else {
          weatherScore -= 30;
          weatherReasons.push('might be too cold without outerwear');
        }
      } else if (temp > 24) {
        if (hasOuterwear) {
          weatherScore -= 25;
          weatherReasons.push('outerwear might be too warm');
        } else {
          weatherScore += 15;
          weatherReasons.push('breathable for warm weather');
        }
      }

      // Check item temperature boundaries
      for (const item of items) {
        if (item.minTempC !== null && item.minTempC !== undefined && temp < item.minTempC) {
          weatherScore -= (item.minTempC - temp) * 2;
        }
        if (item.maxTempC !== null && item.maxTempC !== undefined && temp > item.maxTempC) {
          weatherScore -= (temp - item.maxTempC) * 2;
        }
        if (isRaining) {
          if (item.rainFriendly) {
            weatherScore += 15;
            weatherReasons.push(`${item.name} is rain-friendly`);
          } else if (item.category === 'footwear') {
            weatherScore -= 10;
          }
        }
      }

      // 5. Diversity & Recency Penalty
      let recencyPenalty = 0;
      let daysSinceLastWorn: number | null = null;

      if (outfit.lastWornAt) {
        const lastWornMs = new Date(outfit.lastWornAt).getTime();
        const diffDays = Math.max(0, Math.floor((nowMs - lastWornMs) / (1000 * 60 * 60 * 24)));
        daysSinceLastWorn = diffDays;

        if (diffDays === 0) {
          recencyPenalty += 80; // Worn today!
        } else if (diffDays <= 2) {
          recencyPenalty += 60; // Worn 1-2 days ago
        } else if (diffDays <= 4) {
          recencyPenalty += 35; // Worn within 4 days
        } else if (diffDays <= 7) {
          recencyPenalty += 15; // Worn within a week
        }
      } else {
        // Never worn yet: boost diversity!
        weatherScore += 15;
        weatherReasons.push('fresh addition to your wardrobe rotation');
      }

      // Item-level recency penalty (prevent wearing the exact same top 2 days in a row)
      for (const item of items) {
        if (item.lastWornAt) {
          const itemWornMs = new Date(item.lastWornAt).getTime();
          const itemDiffDays = Math.floor((nowMs - itemWornMs) / (1000 * 60 * 60 * 24));
          if (itemDiffDays <= 1) {
            recencyPenalty += 20;
          }
        }
      }

      // 5b. "Don't Repeat" Context Safeguards (prevents wearing the same outfit to consecutive events with same group/tag)
      const recentSameEventLog = recentLogs.find(log => {
        if (log.outfitId !== outfit.id || log.status !== 'worn') return false;
        const logDateMs = new Date(log.date).getTime();
        const diffDays = Math.floor((nowMs - logDateMs) / (1000 * 60 * 60 * 24));
        if (diffDays > 14) return false;

        // If a specific event tag was requested, penalize if worn to this event recently
        if (options.eventTag && log.eventTag && log.eventTag.toLowerCase() === options.eventTag.toLowerCase()) {
          return true;
        }
        // Even without filter, if worn to a tagged event in the last 7 days, note it
        if (log.eventTag && diffDays <= 7) {
          return true;
        }
        return false;
      });

      if (recentSameEventLog) {
        recencyPenalty += 40;
        weatherReasons.push(`recently worn to ${recentSameEventLog.eventTag || 'event'} (${recentSameEventLog.date})`);
      }

      // 6. Occasion Match
      let occasionBonus = 0;
      if (options.occasion) {
        if (outfit.occasion === options.occasion) {
          occasionBonus += 30;
        } else {
          occasionBonus -= 20;
        }
      }

      // 7. Rating Boost
      const ratingBonus = (outfit.avgRating ?? 3) * 3;

      // 8. Total Score Calculation
      const totalScore = Math.max(
        0,
        Math.round(weatherScore + occasionBonus + ratingBonus - recencyPenalty)
      );

      // Construct readable explanation
      let reason = `Recommended for ${forecast.description.toLowerCase()} (${temp}°C). All items clean.`;
      if (daysSinceLastWorn !== null) {
        reason += ` Last worn ${daysSinceLastWorn === 0 ? 'today' : daysSinceLastWorn + ' days ago'}.`;
      } else {
        reason += ` Ready for its first wear.`;
      }
      if (weatherReasons.length > 0) {
        reason += ` (${weatherReasons.join(', ')})`;
      }

      scoredOutfits.push({
        outfit,
        score: totalScore,
        reason,
        weatherScore,
        recencyPenalty,
        cleanlinessScore: 100,
        daysSinceLastWorn
      });
    }

    // Sort descending by score
    scoredOutfits.sort((a, b) => b.score - a.score);

    return scoredOutfits;
  }

  /**
   * Generates a multi-day upcoming outfit plan (e.g. next 7 days) for travel / offline caching.
   * Rotates through eligible outfits across consecutive days so the user sees varied upcoming looks,
   * while preserving any outfits the user has already explicitly planned/logged for specific dates.
   */
  static async getUpcomingPlan(userId: string, days = 7): Promise<UpcomingDayPlan[]> {
    const safeDays = Math.min(30, Math.max(1, Math.floor(Number(days) || 7)));

    const [recommendations, allOutfits] = await Promise.all([
      this.getRecommendations(userId),
      OutfitService.list(userId)
    ]);

    // Pool of candidate outfits ordered by recommendation score; fall back to all outfits if none are currently clean
    const candidatePool: Array<{ outfit: Outfit; reason?: string }> =
      recommendations.length > 0
        ? recommendations.map((r) => ({ outfit: r.outfit, reason: r.reason }))
        : allOutfits.map((o) => ({ outfit: o, reason: 'Saved outfit from your wardrobe' }));

    const plan: UpcomingDayPlan[] = [];
    const recentlyPickedIds: string[] = [];
    const baseDate = new Date();
    baseDate.setHours(12, 0, 0, 0);

    for (let offset = 0; offset < safeDays; offset++) {
      const target = new Date(baseDate.getTime() + offset * 24 * 60 * 60 * 1000);
      const dateStr = target.toISOString().split('T')[0];

      const plannedLogs = await WearLogService.getAllByDate(userId, dateStr);

      let chosen: { outfit: Outfit; reason?: string } | null = null;
      if (candidatePool.length > 0) {
        // Prefer an outfit not already picked in the current rotation window
        const unused = candidatePool.find((c) => !recentlyPickedIds.includes(c.outfit.id));
        if (unused) {
          chosen = unused;
        } else {
          // Cycle cleanly once all distinct outfits have been used
          chosen = candidatePool[offset % candidatePool.length];
        }

        recentlyPickedIds.push(chosen.outfit.id);
        if (recentlyPickedIds.length >= candidatePool.length) {
          recentlyPickedIds.length = 0;
        }
      }

      // If the user already logged an outfit for this date, also record it in rotation so next day varies
      if (plannedLogs.length > 0 && plannedLogs[0].outfitId) {
        const loggedOutfit = allOutfits.find((o) => o.id === plannedLogs[0].outfitId);
        if (loggedOutfit && !recentlyPickedIds.includes(loggedOutfit.id)) {
          recentlyPickedIds.push(loggedOutfit.id);
        }
      }

      plan.push({
        date: dateStr,
        dayOffset: offset,
        plannedLogs,
        recommendedOutfit: chosen?.outfit ?? null,
        recommendationReason: chosen?.reason
      });
    }

    return plan;
  }
}
