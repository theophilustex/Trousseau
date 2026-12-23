import { describe, it, expect, beforeAll } from 'vitest';
import { runMigrations } from './db/migrate.js';
import { AuthService } from './services/auth.js';
import { ClothingItemService } from './services/items.js';
import { OutfitService } from './services/outfits.js';
import { WearLogService } from './services/wear-logs.js';
import { SocialService } from './services/social.js';
import { RecommendationService } from './services/recommendations.js';
import { BackupService } from './services/backup.js';
import { TripService } from './services/trips.js';
import { BriefingService } from './services/briefing.js';
import { ServerLogService } from './services/logger.js';
import { SampleWardrobeService } from './services/sample.js';

describe('Trousseau Core Engine Tests', () => {
  let userId: string;
  let topItemId: string;
  let bottomItemId: string;
  let jacketItemId: string;
  let outfitId: string;

  beforeAll(() => {
    runMigrations();
  });

  it('1. Registers and authenticates a user', async () => {
    const testUsername = `testuser_${Date.now()}`;
    const user = await AuthService.register({
      username: testUsername,
      displayName: 'Wardrobe Tester',
      email: `${testUsername}@example.com`,
      password: 'SecurePassword123!',
      locationCity: 'New York',
      locationLat: 40.71,
      locationLon: -74.00
    });

    expect(user.id).toBeDefined();
    expect(user.username).toBe(testUsername);
    userId = user.id;

    // Login test
    const loginUser = await AuthService.login({
      usernameOrEmail: testUsername,
      password: 'SecurePassword123!'
    });
    expect(loginUser.id).toBe(userId);
  });

  it('2. Catalogs clothing items with automatic wash threshold defaults', async () => {
    // White Oxford Shirt (tops default to 2 max wears)
    const shirt = await ClothingItemService.create(userId, {
      name: 'White Oxford Shirt',
      category: 'tops',
      brand: 'Uniqlo',
      colors: ['#FFFFFF'],
      season: 'all_season',
      tags: ['office', 'casual'],
      maxWearsBeforeWash: 2
    });
    expect(shirt.maxWearsBeforeWash).toBe(2);
    expect(shirt.wearsSinceWash).toBe(0);
    expect(shirt.status).toBe('clean');
    topItemId = shirt.id;

    // Raw Denim Jeans (max 4 wears)
    const jeans = await ClothingItemService.create(userId, {
      name: 'Selvedge Denim Jeans',
      category: 'bottoms',
      brand: 'Naked & Famous',
      colors: ['#1C39BB'],
      season: 'all_season',
      maxWearsBeforeWash: 4
    });
    bottomItemId = jeans.id;

    // Wool Overcoat (cold weather & rain friendly)
    const coat = await ClothingItemService.create(userId, {
      name: 'Charcoal Wool Overcoat',
      category: 'outerwear',
      colors: ['#36454F'],
      season: 'winter',
      minTempC: 0,
      maxTempC: 12,
      rainFriendly: true,
      maxWearsBeforeWash: 15
    });
    jacketItemId = coat.id;

    const list = await ClothingItemService.list(userId);
    expect(list.length).toBeGreaterThanOrEqual(3);
  });

  it('3. Combines items into an Outfit', async () => {
    const outfit = await OutfitService.create(userId, {
      name: 'Classic Casual Uniform',
      occasion: 'casual',
      season: 'all_season',
      itemIds: [topItemId, bottomItemId, jacketItemId]
    });

    expect(outfit.id).toBeDefined();
    expect(outfit.items?.length).toBe(3);
    outfitId = outfit.id;
  });

  it('4. Tracks daily wears and automatically flags laundry when threshold is met', async () => {
    const today = new Date().toISOString().split('T')[0];

    // Day 1 wear
    const log1 = await WearLogService.create(userId, {
      outfitId,
      itemIds: [topItemId, bottomItemId, jacketItemId],
      date: today,
      status: 'worn'
    });
    expect(log1.status).toBe('worn');

    let shirt = await ClothingItemService.getById(userId, topItemId);
    expect(shirt?.wearsSinceWash).toBe(1);
    expect(shirt?.status).toBe('clean'); // 1 < 2, still clean

    // Day 2 wear
    await WearLogService.create(userId, {
      outfitId,
      itemIds: [topItemId, bottomItemId, jacketItemId],
      date: '2026-11-08',
      status: 'worn'
    });

    shirt = await ClothingItemService.getById(userId, topItemId);
    expect(shirt?.wearsSinceWash).toBe(2);
    // Max wears reached! Must automatically flag needs_wash
    expect(shirt?.status).toBe('needs_wash');
  });

  it('5. Excludes dirty outfits from active recommendations (Cleanliness Gate)', async () => {
    const recs = await RecommendationService.getRecommendations(userId);
    // Since the shirt in our outfit has status 'needs_wash', the outfit should NOT be recommended
    const foundDirty = recs.find(r => r.outfit.id === outfitId);
    expect(foundDirty).toBeUndefined();
  });

  it('6. Washes item, resets wears counter, and restores recommendation eligibility', async () => {
    await ClothingItemService.washItem(userId, topItemId);
    const shirt = await ClothingItemService.getById(userId, topItemId);
    expect(shirt?.wearsSinceWash).toBe(0);
    expect(shirt?.status).toBe('clean');
    expect(shirt?.totalWashes).toBe(1);

    // Now with clean shirt, outfit can be recommended again
    const recs = await RecommendationService.getRecommendations(userId);
    const foundClean = recs.find(r => r.outfit.id === outfitId);
    expect(foundClean).toBeDefined();
  });

  it('7. Supports multi-perspective ratings and comments', async () => {
    // Self rating
    await SocialService.addRating(userId, outfitId, {
      raterType: 'self',
      raterName: 'Self',
      stars: 5,
      feedback: 'Extremely comfortable'
    });

    // Partner rating
    await SocialService.addRating(userId, outfitId, {
      raterType: 'partner',
      raterName: 'Alex',
      stars: 4,
      feedback: 'Looks very sharp'
    });

    // Friend rating
    await SocialService.addRating(userId, outfitId, {
      raterType: 'friend',
      raterName: 'Sam',
      stars: 5
    });

    const outfit = await OutfitService.getById(userId, outfitId);
    expect(outfit?.avgRating).toBe(4.7);
    expect(outfit?.ratingCounts?.self).toBe(1);
    expect(outfit?.ratingCounts?.partner).toBe(1);
    expect(outfit?.ratingCounts?.friend).toBe(1);

    // Add comment
    const comment = await SocialService.addComment(userId, 'Tester', outfitId, {
      content: 'Love this combo with boots!'
    });
    expect(comment.id).toBeDefined();
    const commentsList = await SocialService.listComments(outfitId);
    expect(commentsList.length).toBeGreaterThanOrEqual(1);
  });

  it('8. Exports and restores complete standalone ZIP backup', async () => {
    const zipBuffer = await BackupService.exportUserData(userId);
    expect(zipBuffer).toBeInstanceOf(Buffer);
    expect(zipBuffer.length).toBeGreaterThan(100);

    // Verify import
    const importResult = await BackupService.importUserData(userId, zipBuffer);
    expect(importResult.restoredItems).toBeGreaterThanOrEqual(3);
    expect(importResult.restoredOutfits).toBeGreaterThanOrEqual(1);
  });

  it('9. Computes Cost-Per-Wear (CPW) and Wardrobe Economics analytics', async () => {
    // Update shirt with price $60
    await ClothingItemService.update(userId, topItemId, {
      price: 60,
      purchaseDate: '2026-01-15'
    });

    const shirt = await ClothingItemService.getById(userId, topItemId);
    expect(shirt?.price).toBe(60);
    // Lifetime wears is 2 from test 4
    expect(shirt?.totalLifetimeWears).toBe(2);
    // CPW = 60 / 2 = 30
    expect(shirt?.costPerWear).toBe(30);

    const economics = await ClothingItemService.getWardrobeEconomics(userId);
    expect(economics.totalInvestment).toBeGreaterThanOrEqual(60);
    expect(economics.totalItemsWithPrice).toBeGreaterThanOrEqual(1);
    expect(economics.averageCostPerWear).toBe(30);
    expect(economics.valueChampions.length).toBeGreaterThanOrEqual(1);
    expect(economics.colorDistribution.length).toBeGreaterThanOrEqual(1);
  });

  it('10. Creates trips and generates smart capsule packing recommendations', async () => {
    // Generate capsule for 3-day trip
    const capsule = await TripService.generateCapsule(userId, 3, 'casual');
    expect(capsule.tripDurationDays).toBe(3);
    expect(capsule.recommendedItems.length).toBeGreaterThanOrEqual(2);
    expect(typeof capsule.dirtyItemCount).toBe('number');
    expect(capsule.rationale).toContain('Capsule designed');

    // Create a trip
    const trip = await TripService.create(userId, {
      name: 'Weekend Getaway',
      destination: 'Boston, MA',
      startDate: '2026-12-05',
      endDate: '2026-12-07',
      itemIds: [topItemId, bottomItemId],
      packedItemIds: [topItemId]
    });

    expect(trip.id).toBeDefined();
    expect(trip.name).toBe('Weekend Getaway');
    expect(trip.packedItemIds).toContain(topItemId);

    // Update packed status
    const updatedTrip = await TripService.update(userId, trip.id, {
      packedItemIds: [topItemId, bottomItemId]
    });
    expect(updatedTrip.packedItemIds.length).toBe(2);
  });

  it('11. Applies "Don\'t Repeat" rules for recurring context tags', async () => {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    // Log wearing outfit for "Work"
    await WearLogService.create(userId, {
      outfitId,
      itemIds: [topItemId, bottomItemId],
      date: yesterday,
      status: 'worn',
      eventTag: 'Work'
    });

    // Check recommendations with eventTag: 'Work'
    const recs = await RecommendationService.getRecommendations(userId, {
      eventTag: 'Work'
    });

    const recommendedOutfit = recs.find(r => r.outfit.id === outfitId);
    if (recommendedOutfit) {
      // Must include recency penalty and mention recently worn to Work
      expect(recommendedOutfit.reason.toLowerCase()).toContain('recently worn to work');
    }
  });

  it('12. Assembles personalized Morning Daily Briefing', async () => {
    const briefing = await BriefingService.getDailyBriefing(userId);
    expect(briefing.date).toBeDefined();
    expect(briefing.greeting).toContain('Good morning');
    expect(briefing.weatherSummary).toBeDefined();
    expect(typeof briefing.laundryAlertCount).toBe('number');
    expect(briefing.markdownSummary).toContain('Good Morning');
  });

  it('13. Allows registering multiple accounts without providing an email', async () => {
    const u1 = await AuthService.register({
      username: `noemail_a_${Date.now()}`,
      displayName: 'No Email A',
      password: 'Password123!'
    });
    expect(u1.email).toBeNull();

    const u2 = await AuthService.register({
      username: `noemail_b_${Date.now()}`,
      displayName: 'No Email B',
      email: '',
      password: 'Password123!'
    });
    expect(u2.email).toBeNull();

    const loggedIn = await AuthService.login({
      usernameOrEmail: u1.username,
      password: 'Password123!'
    });
    expect(loggedIn.id).toBe(u1.id);
  });

  it('14. Supports self-service password change and reset-code password recovery', async () => {
    const uname = `pwreset_${Date.now()}`;
    const user = await AuthService.register({
      username: uname,
      displayName: 'PW Tester',
      password: 'OldPassword123!'
    });

    // Change password with wrong current password should fail
    await expect(
      AuthService.changePassword(user.id, 'WrongPassword!', 'NewPassword123!')
    ).rejects.toThrow('Current password is incorrect');

    // Change password with correct current password
    await AuthService.changePassword(user.id, 'OldPassword123!', 'MidPassword123!');
    await expect(
      AuthService.login({ usernameOrEmail: uname, password: 'OldPassword123!' })
    ).rejects.toThrow('Invalid username/email or password');

    const afterChange = await AuthService.login({ usernameOrEmail: uname, password: 'MidPassword123!' });
    expect(afterChange.id).toBe(user.id);

    // Forgot password -> code logged in ServerLogService
    const reqRes = await AuthService.requestPasswordReset(uname);
    expect(reqRes.requested).toBe(true);

    const { logs } = ServerLogService.list({ category: 'auth', search: uname, limit: 10 });
    const resetLog = logs.find((l) => l.details && typeof l.details.resetCode === 'string');
    expect(resetLog).toBeDefined();
    const code = resetLog!.details!.resetCode as string;

    // Reset password using code
    await AuthService.resetPasswordWithCode(uname, code, 'RecoveredPass123!');
    const afterReset = await AuthService.login({ usernameOrEmail: uname, password: 'RecoveredPass123!' });
    expect(afterReset.id).toBe(user.id);

    // Reusing the same code must fail
    await expect(
      AuthService.resetPasswordWithCode(uname, code, 'AnotherPass123!')
    ).rejects.toThrow('Invalid or already used reset code');
  });

  it('15. Supports admin user management, password reset, and server log viewing', async () => {
    // Ensure we have an admin user
    const allUsers = await AuthService.listUsers();
    const admin = allUsers.find((u) => u.isAdmin);
    expect(admin).toBeDefined();

    const targetName = `managed_${Date.now()}`;
    const target = await AuthService.register({
      username: targetName,
      displayName: 'Managed User',
      password: 'InitialPassword1!'
    });

    // Admin resets target user's password
    const resetUser = await AuthService.adminResetPassword(admin!.id, target.id, 'AdminSetPass123!');
    expect(resetUser.id).toBe(target.id);

    const loggedIn = await AuthService.login({
      usernameOrEmail: targetName,
      password: 'AdminSetPass123!'
    });
    expect(loggedIn.id).toBe(target.id);

    // Admin promotes & demotes target user
    const promoted = await AuthService.adminSetRole(admin!.id, target.id, true);
    expect(promoted.isAdmin).toBe(true);
    const demoted = await AuthService.adminSetRole(admin!.id, target.id, false);
    expect(demoted.isAdmin).toBe(false);

    // Admin cannot demote themselves
    await expect(
      AuthService.adminSetRole(admin!.id, admin!.id, false)
    ).rejects.toThrow('cannot remove your own admin');

    // Error logging and log querying
    ServerLogService.error('error', 'Simulated error for admin log viewer test', { code: 'E_TEST' }, admin!.id);
    const errLogs = ServerLogService.list({ level: 'error', search: 'Simulated error' });
    expect(errLogs.total).toBeGreaterThanOrEqual(1);
    expect(errLogs.logs[0].details?.code).toBe('E_TEST');
  });

  it('16. Supports multiple outfits/events in the same day', async () => {
    const multiDate = '2026-12-25';

    // First outfit of the day (Work)
    const morningLog = await WearLogService.create(userId, {
      outfitId,
      itemIds: [topItemId, bottomItemId],
      date: multiDate,
      status: 'worn',
      eventTag: 'Work'
    });

    // Second outfit of the same day (Date Night)
    const eveningLog = await WearLogService.create(userId, {
      outfitId,
      itemIds: [jacketItemId, bottomItemId],
      date: multiDate,
      status: 'planned',
      eventTag: 'Date Night'
    });

    expect(morningLog.id).not.toBe(eveningLog.id);

    const allForDay = await WearLogService.getAllByDate(userId, multiDate);
    expect(allForDay.length).toBe(2);
    expect(allForDay[0].eventTag).toBe('Work');
    expect(allForDay[1].eventTag).toBe('Date Night');

    // Confirm second outfit
    const confirmedEvening = await WearLogService.confirmWear(userId, eveningLog.id, {
      status: 'worn',
      eventTag: 'Date Night'
    });
    expect(confirmedEvening.status).toBe('worn');

    // Delete second outfit slot
    const deleted = await WearLogService.delete(userId, eveningLog.id);
    expect(deleted).toBe(true);

    const remaining = await WearLogService.getAllByDate(userId, multiDate);
    expect(remaining.length).toBe(1);
    expect(remaining[0].id).toBe(morningLog.id);
  });

  it('17. Generates multi-day upcoming outfit plan for offline travel sync', async () => {
    const plan7 = await RecommendationService.getUpcomingPlan(userId, 7);
    expect(plan7.length).toBe(7);

    // Dates should be sequential and distinct
    const uniqueDates = new Set(plan7.map((d) => d.date));
    expect(uniqueDates.size).toBe(7);
    expect(plan7[0].dayOffset).toBe(0);
    expect(plan7[6].dayOffset).toBe(6);

    // Should provide a recommended outfit for each day
    expect(plan7[0].recommendedOutfit).not.toBeNull();

    // Custom day count (e.g. 10 days)
    const plan10 = await RecommendationService.getUpcomingPlan(userId, 10);
    expect(plan10.length).toBe(10);
  });

  it('18. Seeds and cleanly clears Sample Wardrobe without affecting user items', async () => {
    const beforeCount = (await ClothingItemService.list(userId)).length;

    const seeded = await SampleWardrobeService.seed(userId);
    expect(seeded.createdItems).toBeGreaterThanOrEqual(8);
    expect(seeded.createdOutfits).toBeGreaterThanOrEqual(3);

    // Calling seed again should be idempotent
    const secondSeed = await SampleWardrobeService.seed(userId);
    expect(secondSeed.createdItems).toBe(0);

    const cleared = await SampleWardrobeService.clear(userId);
    expect(cleared.deletedItems).toBe(seeded.createdItems);
    expect(cleared.deletedOutfits).toBe(seeded.createdOutfits);

    // Original user items remain untouched
    const afterCount = (await ClothingItemService.list(userId)).length;
    expect(afterCount).toBe(beforeCount);
  });
});
