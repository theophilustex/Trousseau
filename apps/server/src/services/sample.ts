import { ClothingItemService } from './items.js';
import { OutfitService } from './outfits.js';
import { WearLogService } from './wear-logs.js';
import type { CreateClothingItemInput, Occasion, Season } from '@trousseau/shared';

export const SAMPLE_TAG = 'sample_demo';

const SAMPLE_ITEMS: CreateClothingItemInput[] = [
  {
    name: 'Crisp White Oxford Shirt',
    category: 'tops',
    brand: 'Uniqlo',
    size: 'M',
    colors: ['#FFFFFF'],
    season: 'all_season',
    tags: [SAMPLE_TAG, 'office', 'versatile'],
    maxWearsBeforeWash: 2,
    price: 49.9
  },
  {
    name: 'Navy Merino Crewneck',
    category: 'tops',
    brand: 'Everlane',
    size: 'M',
    colors: ['#1E3A5F'],
    season: 'fall',
    tags: [SAMPLE_TAG, 'layering', 'smart'],
    maxWearsBeforeWash: 4,
    price: 88
  },
  {
    name: 'Heavyweight Charcoal Tee',
    category: 'tops',
    brand: 'Buck Mason',
    size: 'M',
    colors: ['#36454F'],
    season: 'all_season',
    tags: [SAMPLE_TAG, 'casual', 'weekend'],
    maxWearsBeforeWash: 2,
    price: 45
  },
  {
    name: 'Dark Indigo Selvedge Jeans',
    category: 'bottoms',
    brand: "Levi's",
    size: '32/30',
    colors: ['#1B2A4A'],
    season: 'all_season',
    tags: [SAMPLE_TAG, 'casual', 'everyday'],
    maxWearsBeforeWash: 5,
    price: 118
  },
  {
    name: 'Sand Tailored Chinos',
    category: 'bottoms',
    brand: 'Bonobos',
    size: '32/30',
    colors: ['#C2B280'],
    season: 'all_season',
    tags: [SAMPLE_TAG, 'office', 'smart'],
    maxWearsBeforeWash: 4,
    price: 99
  },
  {
    name: 'Olive Water-Resistant Trench',
    category: 'outerwear',
    brand: 'Rains',
    size: 'M',
    colors: ['#556B2F'],
    season: 'spring',
    tags: [SAMPLE_TAG, 'rain', 'commute'],
    maxWearsBeforeWash: 15,
    rainFriendly: true,
    price: 145
  },
  {
    name: 'White Leather Minimalist Sneakers',
    category: 'footwear',
    brand: 'Veja',
    size: '10',
    colors: ['#F5F5F4'],
    season: 'all_season',
    tags: [SAMPLE_TAG, 'everyday', 'walking'],
    maxWearsBeforeWash: 30,
    price: 150
  },
  {
    name: 'Espresso Suede Chelsea Boots',
    category: 'footwear',
    brand: 'Thursday',
    size: '10',
    colors: ['#4A3728'],
    season: 'fall',
    tags: [SAMPLE_TAG, 'smart', 'evening'],
    maxWearsBeforeWash: 25,
    rainFriendly: true,
    price: 199
  },
  {
    name: 'Linen Relaxed Two-Piece Set',
    category: 'two_piece',
    brand: 'COS',
    size: 'M',
    colors: ['#D6CCC2'],
    season: 'summer',
    tags: [SAMPLE_TAG, 'travel', 'weekend'],
    maxWearsBeforeWash: 2,
    price: 165
  }
];

export class SampleWardrobeService {
  static async seed(userId: string): Promise<{ createdItems: number; createdOutfits: number }> {
    const existingItems = await ClothingItemService.list(userId, { tag: SAMPLE_TAG });
    if (existingItems.length > 0) {
      return { createdItems: 0, createdOutfits: 0 };
    }

    const created: Record<string, string> = {};
    for (const def of SAMPLE_ITEMS) {
      const item = await ClothingItemService.create(userId, def);
      created[def.name] = item.id;
    }

    const sampleOutfits: Array<{
      name: string;
      occasion: Occasion;
      season: Season;
      itemNames: string[];
    }> = [
      {
        name: 'Smart Casual Office',
        occasion: 'business',
        season: 'all_season',
        itemNames: [
          'Crisp White Oxford Shirt',
          'Sand Tailored Chinos',
          'Espresso Suede Chelsea Boots'
        ]
      },
      {
        name: 'Weekend Coffee Run',
        occasion: 'casual',
        season: 'all_season',
        itemNames: [
          'Heavyweight Charcoal Tee',
          'Dark Indigo Selvedge Jeans',
          'White Leather Minimalist Sneakers'
        ]
      },
      {
        name: 'Rainy Day Commute',
        occasion: 'casual',
        season: 'fall',
        itemNames: [
          'Navy Merino Crewneck',
          'Dark Indigo Selvedge Jeans',
          'Olive Water-Resistant Trench',
          'Espresso Suede Chelsea Boots'
        ]
      },
      {
        name: 'Effortless Travel Set',
        occasion: 'casual',
        season: 'summer',
        itemNames: [
          'Linen Relaxed Two-Piece Set',
          'White Leather Minimalist Sneakers'
        ]
      }
    ];

    let createdOutfits = 0;
    for (const outfitDef of sampleOutfits) {
      const itemIds = outfitDef.itemNames.map((n) => created[n]).filter(Boolean);
      if (itemIds.length > 0) {
        await OutfitService.create(userId, {
          name: outfitDef.name,
          occasion: outfitDef.occasion,
          season: outfitDef.season,
          isPublic: false,
          itemIds
        });
        createdOutfits++;
      }
    }

    return {
      createdItems: SAMPLE_ITEMS.length,
      createdOutfits
    };
  }

  static async clear(userId: string): Promise<{ deletedItems: number; deletedOutfits: number }> {
    const sampleItems = await ClothingItemService.list(userId, { tag: SAMPLE_TAG });
    const sampleItemIds = new Set(sampleItems.map((i) => i.id));
    if (sampleItemIds.size === 0) {
      return { deletedItems: 0, deletedOutfits: 0 };
    }

    // Delete outfits composed solely of sample items
    const allOutfits = await OutfitService.list(userId);
    const sampleOutfitIds = new Set<string>();
    let deletedOutfits = 0;
    for (const outfit of allOutfits) {
      if (outfit.itemIds.length > 0 && outfit.itemIds.every((id) => sampleItemIds.has(id))) {
        sampleOutfitIds.add(outfit.id);
        await OutfitService.delete(userId, outfit.id);
        deletedOutfits++;
      }
    }

    // Delete any wear logs that only referenced sample outfits/items
    const logs = await WearLogService.list(userId, 200);
    for (const log of logs) {
      const isSampleLog =
        (log.outfitId && sampleOutfitIds.has(log.outfitId)) ||
        (log.itemIds.length > 0 && log.itemIds.every((id) => sampleItemIds.has(id)));
      if (isSampleLog) {
        await WearLogService.delete(userId, log.id);
      }
    }

    let deletedItems = 0;
    for (const item of sampleItems) {
      const ok = await ClothingItemService.delete(userId, item.id);
      if (ok) deletedItems++;
    }

    return { deletedItems, deletedOutfits };
  }
}
