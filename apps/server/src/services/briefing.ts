import {
  type DailyBriefing,
  formatTemp
} from '@trousseau/shared';
import { AuthService } from './auth.js';
import { WeatherService } from './weather.js';
import { RecommendationService } from './recommendations.js';
import { ClothingItemService } from './items.js';

export class BriefingService {
  static async getDailyBriefing(userId: string): Promise<DailyBriefing> {
    const user = await AuthService.getUserById(userId);
    const today = new Date().toISOString().split('T')[0];

    // 1. Weather
    const forecast = await WeatherService.getForecast(
      user?.locationLat ?? 40.7128,
      user?.locationLon ?? -74.0060,
      user?.locationCity ?? 'Local'
    );

    const umbrellaNeeded = forecast.isRaining || forecast.precipitationProbability >= 40;
    const weatherSummary = `${forecast.description} with high of ${formatTemp(forecast.tempHighC, 'C')} (${formatTemp(forecast.tempHighC, 'F')}) and low of ${formatTemp(forecast.tempLowC, 'C')} (${formatTemp(forecast.tempLowC, 'F')}).`;

    // 2. Recommended Outfit
    const recommendations = await RecommendationService.getRecommendations(userId, {
      targetDate: today
    });
    const topRec = recommendations[0] || null;

    // 3. Laundry Status
    const dirtyItems = await ClothingItemService.list(userId, { status: 'needs_wash' });
    const inLaundry = await ClothingItemService.list(userId, { status: 'in_laundry' });
    const laundryAlertCount = dirtyItems.length + inLaundry.length;

    // 4. Personalized Closet Tip
    let closetTip = 'Your wardrobe rotation is well-balanced today!';
    if (umbrellaNeeded) {
      closetTip = '☔ Rain or precipitation is likely today — pair with water-resistant footwear or an outer layer.';
    } else if (laundryAlertCount >= 5) {
      closetTip = `🧺 You have ${laundryAlertCount} items waiting in your laundry basket. Consider running a cycle soon!`;
    } else if (topRec?.daysSinceLastWorn && topRec.daysSinceLastWorn > 30) {
      closetTip = `✨ Today is a great opportunity to rediscover your "${topRec.outfit.name}", last worn ${topRec.daysSinceLastWorn} days ago.`;
    }

    // 5. Formatted Markdown Summary
    const greetingName = user?.displayName || user?.username || 'there';
    const lines: string[] = [
      `## 🌅 Good Morning, ${greetingName}!`,
      `**Date**: ${today}`,
      `**Weather**: ${forecast.isRaining ? '🌧️' : '🌤️'} ${Math.round(forecast.tempCurrentC)}°C / ${Math.round((forecast.tempCurrentC * 9) / 5 + 32)}°F • ${forecast.description}${umbrellaNeeded ? ' (Umbrella recommended ☔)' : ''}`,
      '',
      `### 👔 Today's Look: ${topRec ? topRec.outfit.name : 'No outfits available'}`,
      topRec?.reason ? `*${topRec.reason}*` : '',
      ...(topRec?.outfit?.items ? topRec.outfit.items.map(i => `- ${i.name} (${i.category})`) : []),
      '',
      `### 🧺 Laundry Basket: ${laundryAlertCount} item${laundryAlertCount === 1 ? '' : 's'} waiting`,
      `💡 **Daily Tip**: ${closetTip}`
    ].filter(Boolean);

    const markdownSummary = lines.join('\n');

    return {
      date: today,
      greeting: `Good morning, ${greetingName}!`,
      weatherSummary,
      isRaining: forecast.isRaining,
      umbrellaNeeded,
      tempCurrentC: forecast.tempCurrentC,
      tempHighC: forecast.tempHighC,
      tempLowC: forecast.tempLowC,
      recommendedOutfit: topRec?.outfit ?? null,
      recommendationReason: topRec?.reason,
      laundryAlertCount,
      closetTip,
      markdownSummary
    };
  }
}
