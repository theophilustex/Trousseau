import { z } from 'zod';

// ==========================================
// 1. Enums and Constants
// ==========================================

export const ClothingCategories = [
  'tops',
  'bottoms',
  'outerwear',
  'footwear',
  'accessories',
  'one_piece',
  'two_piece',
  'undergarments'
] as const;
export type ClothingCategory = typeof ClothingCategories[number];

export function formatCategoryLabel(category: string): string {
  if (!category) return '';
  return category
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export const Occasions = [
  'casual',
  'business',
  'formal',
  'date_night',
  'sport',
  'loungewear',
  'party'
] as const;
export type Occasion = typeof Occasions[number];

export const Seasons = [
  'spring',
  'summer',
  'fall',
  'winter',
  'all_season'
] as const;
export type Season = typeof Seasons[number];

export const WashStatuses = [
  'clean',
  'needs_wash',
  'in_laundry',
  'dry_cleaning'
] as const;
export type WashStatus = typeof WashStatuses[number];

export const RaterTypes = [
  'self',
  'partner',
  'friend'
] as const;
export type RaterType = typeof RaterTypes[number];

export const WearLogStatuses = [
  'planned',
  'worn',
  'skipped'
] as const;
export type WearLogStatus = typeof WearLogStatuses[number];

// Temperature helpers
export type TemperatureUnit = 'C' | 'F';

export function celsiusToFahrenheit(celsius: number): number {
  return Math.round((celsius * 9) / 5 + 32);
}

export function formatTemp(tempC: number | null | undefined, unit: TemperatureUnit = 'F'): string {
  if (tempC === null || tempC === undefined) return '--';
  if (unit === 'F') {
    return `${celsiusToFahrenheit(tempC)}°F`;
  }
  return `${Math.round(tempC)}°C`;
}

// Cost-Per-Wear calculation helper
export function calculateCostPerWear(price: number | null | undefined, lifetimeWears: number): number | null {
  if (price === null || price === undefined || price <= 0) return null;
  if (lifetimeWears <= 0) return price;
  return Math.round((price / lifetimeWears) * 100) / 100;
}

// Common default wash thresholds
export const DEFAULT_MAX_WEARS: Record<ClothingCategory, number> = {
  tops: 2,
  bottoms: 4,
  outerwear: 15,
  footwear: 30,
  accessories: 20,
  one_piece: 2,
  two_piece: 2,
  undergarments: 1
};

// ==========================================
// 2. User & Auth Schemas
// ==========================================

const OptionalEmailSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
  z.string().email().optional()
);

export const UserSchema = z.object({
  id: z.string(),
  username: z.string().min(3).max(30),
  displayName: z.string().min(1).max(50),
  email: z.string().email().optional().nullable(),
  isAdmin: z.boolean().default(false),
  locationCity: z.string().optional().nullable(),
  locationLat: z.number().optional().nullable(),
  locationLon: z.number().optional().nullable(),
  createdAt: z.string(),
  updatedAt: z.string()
});
export type User = z.infer<typeof UserSchema>;

export const RegisterInputSchema = z.object({
  username: z.string().min(3).max(30),
  displayName: z.string().min(1).max(50),
  email: OptionalEmailSchema,
  password: z.string().min(8),
  locationCity: z.string().optional(),
  locationLat: z.number().optional(),
  locationLon: z.number().optional()
});
export type RegisterInput = z.input<typeof RegisterInputSchema>;

export const LoginInputSchema = z.object({
  usernameOrEmail: z.string().min(1),
  password: z.string().min(1)
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

export const ChangePasswordInputSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters')
});
export type ChangePasswordInput = z.infer<typeof ChangePasswordInputSchema>;

export const ForgotPasswordInputSchema = z.object({
  usernameOrEmail: z.string().min(1, 'Username or email is required')
});
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordInputSchema>;

export const ResetPasswordInputSchema = z.object({
  usernameOrEmail: z.string().min(1, 'Username or email is required'),
  resetCode: z.string().min(1, 'Reset code is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters')
});
export type ResetPasswordInput = z.infer<typeof ResetPasswordInputSchema>;

export const AdminResetPasswordInputSchema = z.object({
  newPassword: z.string().min(8, 'New password must be at least 8 characters')
});
export type AdminResetPasswordInput = z.infer<typeof AdminResetPasswordInputSchema>;

export const AdminUpdateRoleInputSchema = z.object({
  isAdmin: z.boolean()
});
export type AdminUpdateRoleInput = z.infer<typeof AdminUpdateRoleInputSchema>;

export const ServerLogLevels = ['info', 'warn', 'error'] as const;
export type ServerLogLevel = typeof ServerLogLevels[number];

export const ServerLogSchema = z.object({
  id: z.string(),
  level: z.enum(ServerLogLevels),
  category: z.string(),
  message: z.string(),
  details: z.record(z.any()).optional().nullable(),
  userId: z.string().optional().nullable(),
  createdAt: z.string()
});
export type ServerLog = z.infer<typeof ServerLogSchema>;

export const AuthResponseSchema = z.object({
  token: z.string(),
  user: UserSchema
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

// ==========================================
// 3. Clothing Item Schemas
// ==========================================

export const ClothingItemSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string().min(1).max(100),
  category: z.enum(ClothingCategories),
  subcategory: z.string().optional().nullable(),
  brand: z.string().optional().nullable(),
  size: z.string().optional().nullable(),
  colors: z.array(z.string()).default([]),
  season: z.enum(Seasons).default('all_season'),
  tags: z.array(z.string()).default([]),
  imageUrl: z.string().optional().nullable(),
  thumbnailUrl: z.string().optional().nullable(),
  hasTransparentBg: z.boolean().default(false),
  wearsSinceWash: z.number().int().nonnegative().default(0),
  maxWearsBeforeWash: z.number().int().positive().default(2),
  totalLifetimeWears: z.number().int().nonnegative().default(0),
  totalWashes: z.number().int().nonnegative().default(0),
  status: z.enum(WashStatuses).default('clean'),
  minTempC: z.number().optional().nullable(),
  maxTempC: z.number().optional().nullable(),
  rainFriendly: z.boolean().default(false),
  price: z.number().nonnegative().optional().nullable(),
  purchaseDate: z.string().optional().nullable(),
  costPerWear: z.number().optional().nullable(),
  notes: z.string().optional().nullable(),
  lastWornAt: z.string().optional().nullable(),
  createdAt: z.string(),
  updatedAt: z.string()
});
export type ClothingItem = z.infer<typeof ClothingItemSchema>;

export const CreateClothingItemSchema = z.object({
  name: z.string().min(1).max(100),
  category: z.enum(ClothingCategories),
  subcategory: z.string().optional(),
  brand: z.string().optional(),
  size: z.string().optional(),
  colors: z.array(z.string()).default([]),
  season: z.enum(Seasons).default('all_season'),
  tags: z.array(z.string()).default([]),
  imageUrl: z.string().optional(),
  thumbnailUrl: z.string().optional(),
  hasTransparentBg: z.boolean().default(false),
  maxWearsBeforeWash: z.number().int().positive().optional(),
  minTempC: z.number().optional(),
  maxTempC: z.number().optional(),
  rainFriendly: z.boolean().default(false),
  price: z.number().nonnegative().optional(),
  purchaseDate: z.string().optional(),
  notes: z.string().optional()
});
export type CreateClothingItemInput = z.input<typeof CreateClothingItemSchema>;

export const UpdateClothingItemSchema = CreateClothingItemSchema.partial().extend({
  status: z.enum(WashStatuses).optional(),
  wearsSinceWash: z.number().int().nonnegative().optional()
});
export type UpdateClothingItemInput = z.input<typeof UpdateClothingItemSchema>;

// ==========================================
// 4. Outfit Schemas
// ==========================================

export const OutfitSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string().min(1).max(100),
  occasion: z.enum(Occasions).default('casual'),
  season: z.enum(Seasons).default('all_season'),
  isPublic: z.boolean().default(false),
  itemIds: z.array(z.string()),
  items: z.array(ClothingItemSchema).optional(),
  avgRating: z.number().optional().nullable(),
  ratingCounts: z.object({
    self: z.number().default(0),
    partner: z.number().default(0),
    friend: z.number().default(0)
  }).optional(),
  lastWornAt: z.string().optional().nullable(),
  wearCount: z.number().int().nonnegative().default(0),
  createdAt: z.string(),
  updatedAt: z.string()
});
export type Outfit = z.infer<typeof OutfitSchema>;

export const CreateOutfitSchema = z.object({
  name: z.string().min(1).max(100),
  occasion: z.enum(Occasions).default('casual'),
  season: z.enum(Seasons).default('all_season'),
  isPublic: z.boolean().default(false),
  itemIds: z.array(z.string()).min(1, 'An outfit must have at least one clothing item')
});
export type CreateOutfitInput = z.infer<typeof CreateOutfitSchema>;

export const UpdateOutfitSchema = CreateOutfitSchema.partial();
export type UpdateOutfitInput = z.infer<typeof UpdateOutfitSchema>;

// ==========================================
// 5. Wear Log & Daily Tracking Schemas
// ==========================================

export const WearLogSchema = z.object({
  id: z.string(),
  userId: z.string(),
  outfitId: z.string().optional().nullable(),
  outfitName: z.string().optional().nullable(),
  itemIds: z.array(z.string()),
  date: z.string(), // YYYY-MM-DD
  status: z.enum(WearLogStatuses).default('planned'),
  notes: z.string().optional().nullable(),
  eventTag: z.string().optional().nullable(),
  photoUrl: z.string().optional().nullable(),
  confirmedAt: z.string().optional().nullable(),
  createdAt: z.string(),
  updatedAt: z.string()
});
export type WearLog = z.infer<typeof WearLogSchema>;

export const CreateWearLogSchema = z.object({
  outfitId: z.string().optional(),
  itemIds: z.array(z.string()).min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be formatted as YYYY-MM-DD'),
  status: z.enum(WearLogStatuses).default('planned'),
  notes: z.string().optional(),
  eventTag: z.string().optional(),
  photoUrl: z.string().optional()
});
export type CreateWearLogInput = z.infer<typeof CreateWearLogSchema>;

export const ConfirmWearLogSchema = z.object({
  status: z.enum(['worn', 'skipped']),
  replacementOutfitId: z.string().optional(),
  notes: z.string().optional(),
  eventTag: z.string().optional(),
  photoUrl: z.string().optional()
});
export type ConfirmWearLogInput = z.infer<typeof ConfirmWearLogSchema>;

// ==========================================
// 6. Rating & Comment Schemas
// ==========================================

export const RatingSchema = z.object({
  id: z.string(),
  outfitId: z.string(),
  userId: z.string(),
  raterType: z.enum(RaterTypes),
  raterName: z.string().min(1).max(50),
  stars: z.number().int().min(1).max(5),
  feedback: z.string().max(500).optional().nullable(),
  createdAt: z.string(),
  updatedAt: z.string()
});
export type Rating = z.infer<typeof RatingSchema>;

export const CreateRatingSchema = z.object({
  raterType: z.enum(RaterTypes),
  raterName: z.string().min(1).max(50),
  stars: z.number().int().min(1).max(5),
  feedback: z.string().max(500).optional()
});
export type CreateRatingInput = z.infer<typeof CreateRatingSchema>;

export const CommentSchema = z.object({
  id: z.string(),
  outfitId: z.string(),
  userId: z.string(),
  userName: z.string(),
  content: z.string().min(1).max(1000),
  createdAt: z.string(),
  updatedAt: z.string()
});
export type Comment = z.infer<typeof CommentSchema>;

export const CreateCommentSchema = z.object({
  content: z.string().min(1).max(1000)
});
export type CreateCommentInput = z.infer<typeof CreateCommentSchema>;

// ==========================================
// 7. Weather & Recommendation Schemas
// ==========================================

export const WeatherForecastSchema = z.object({
  date: z.string(), // YYYY-MM-DD
  tempCurrentC: z.number(),
  tempHighC: z.number(),
  tempLowC: z.number(),
  precipitationProbability: z.number(), // 0 to 100
  weatherCode: z.number(),
  description: z.string(),
  isRaining: z.boolean(),
  city: z.string().optional()
});
export type WeatherForecast = z.infer<typeof WeatherForecastSchema>;

export const OutfitRecommendationSchema = z.object({
  outfit: OutfitSchema,
  score: z.number(),
  reason: z.string(),
  weatherScore: z.number(),
  recencyPenalty: z.number(),
  cleanlinessScore: z.number(),
  daysSinceLastWorn: z.number().nullable()
});
export type OutfitRecommendation = z.infer<typeof OutfitRecommendationSchema>;

export const UpcomingDayPlanSchema = z.object({
  date: z.string(), // YYYY-MM-DD
  dayOffset: z.number().int().nonnegative(),
  plannedLogs: z.array(WearLogSchema),
  recommendedOutfit: OutfitSchema.nullable(),
  recommendationReason: z.string().optional()
});
export type UpcomingDayPlan = z.infer<typeof UpcomingDayPlanSchema>;

// ==========================================
// 8. Trips & Packing Schemas
// ==========================================

export const TripSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string().min(1).max(100),
  destination: z.string().min(1).max(100),
  startDate: z.string(), // YYYY-MM-DD
  endDate: z.string(),   // YYYY-MM-DD
  itemIds: z.array(z.string()),
  items: z.array(ClothingItemSchema).optional(),
  packedItemIds: z.array(z.string()).default([]),
  notes: z.string().optional().nullable(),
  createdAt: z.string(),
  updatedAt: z.string()
});
export type Trip = z.infer<typeof TripSchema>;

export const CreateTripSchema = z.object({
  name: z.string().min(1).max(100),
  destination: z.string().min(1).max(100),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be formatted as YYYY-MM-DD'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be formatted as YYYY-MM-DD'),
  itemIds: z.array(z.string()).default([]),
  packedItemIds: z.array(z.string()).default([]),
  notes: z.string().optional()
});
export type CreateTripInput = z.infer<typeof CreateTripSchema>;

export const UpdateTripSchema = CreateTripSchema.partial();
export type UpdateTripInput = z.infer<typeof UpdateTripSchema>;

export const TripCapsuleRecommendationSchema = z.object({
  tripDurationDays: z.number(),
  recommendedItems: z.array(ClothingItemSchema),
  dirtyItemCount: z.number(),
  dirtyItems: z.array(ClothingItemSchema),
  rationale: z.string()
});
export type TripCapsuleRecommendation = z.infer<typeof TripCapsuleRecommendationSchema>;

// ==========================================
// 9. Wardrobe Economics & Analytics Schemas
// ==========================================

export const ColorDistributionItemSchema = z.object({
  color: z.string(),
  count: z.number(),
  percentage: z.number()
});
export type ColorDistributionItem = z.infer<typeof ColorDistributionItemSchema>;

export const WardrobeEconomicsSchema = z.object({
  totalInvestment: z.number(),
  totalItemsWithPrice: z.number(),
  averageCostPerWear: z.number().nullable(),
  valueChampions: z.array(ClothingItemSchema),
  declutterCandidates: z.array(ClothingItemSchema),
  colorDistribution: z.array(ColorDistributionItemSchema)
});
export type WardrobeEconomics = z.infer<typeof WardrobeEconomicsSchema>;

// ==========================================
// 10. Morning Daily Briefing Schemas
// ==========================================

export const DailyBriefingSchema = z.object({
  date: z.string(),
  greeting: z.string(),
  weatherSummary: z.string(),
  isRaining: z.boolean(),
  umbrellaNeeded: z.boolean(),
  tempCurrentC: z.number(),
  tempHighC: z.number(),
  tempLowC: z.number(),
  recommendedOutfit: OutfitSchema.nullable(),
  recommendationReason: z.string().optional(),
  laundryAlertCount: z.number(),
  closetTip: z.string(),
  markdownSummary: z.string()
});
export type DailyBriefing = z.infer<typeof DailyBriefingSchema>;

// ==========================================
// 11. Backup & Export Schemas
// ==========================================

export const ExportManifestSchema = z.object({
  version: z.literal('1.0.0'),
  exportedAt: z.string(),
  appName: z.literal('Trousseau'),
  user: UserSchema,
  items: z.array(ClothingItemSchema),
  outfits: z.array(OutfitSchema),
  wearLogs: z.array(WearLogSchema),
  ratings: z.array(RatingSchema),
  comments: z.array(CommentSchema),
  trips: z.array(TripSchema).optional()
});
export type ExportManifest = z.infer<typeof ExportManifestSchema>;
