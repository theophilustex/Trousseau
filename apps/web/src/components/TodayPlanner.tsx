import React, { useState } from 'react';
import {
  CheckCircle2,
  RefreshCw,
  Sun,
  CloudRain,
  Calendar,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Camera,
  Tag,
  Upload,
  X,
  Plus,
  Trash2
} from 'lucide-react';
import type {
  OutfitRecommendation,
  WeatherForecast,
  WearLog,
  Outfit,
  ClothingItem,
  TemperatureUnit
} from '@trousseau/shared';
import { formatTemp, celsiusToFahrenheit, formatCategoryLabel } from '@trousseau/shared';
import { MorningBriefingModal } from './MorningBriefingModal.js';
import { ImageLightbox } from './ImageLightbox.js';

const EVENT_TAG_PRESETS = ['Work', 'Date Night', 'Casual', 'Formal', 'Gym', 'Party', 'Travel'];

interface TodayPlannerProps {
  weather: WeatherForecast | null;
  todayLogs: WearLog[];
  recommendations: OutfitRecommendation[];
  allOutfits: Outfit[];
  allItems: ClothingItem[];
  hasSampleItems?: boolean;
  tempUnit: TemperatureUnit;
  onConfirmTodayWear: (
    status: 'worn' | 'skipped',
    replacementOutfitId?: string,
    eventTag?: string,
    photoFile?: File,
    targetLogId?: string
  ) => Promise<void>;
  onPlanOutfit: (outfitId: string, eventTag?: string, status?: 'planned' | 'worn') => Promise<void>;
  onRemoveTodayOutfit: (logId: string) => Promise<void>;
  onSeedSampleWardrobe?: () => Promise<void>;
  onClearSampleWardrobe?: () => Promise<void>;
  onGoToOutfitBuilder: () => void;
  onGoToWardrobe: () => void;
  onGoToLaundry?: () => void;
}

interface DailyOutfitSlot {
  key: string;
  log: WearLog | null;
  outfit: Outfit | undefined;
  rec: OutfitRecommendation | undefined;
}

export const TodayPlanner: React.FC<TodayPlannerProps> = ({
  weather,
  todayLogs,
  recommendations,
  allOutfits,
  allItems,
  hasSampleItems = false,
  tempUnit,
  onConfirmTodayWear,
  onPlanOutfit,
  onRemoveTodayOutfit,
  onSeedSampleWardrobe,
  onClearSampleWardrobe,
  onGoToOutfitBuilder,
  onGoToWardrobe,
  onGoToLaundry
}) => {
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSampleLoading, setIsSampleLoading] = useState(false);
  const [swapTargetLogId, setSwapTargetLogId] = useState<string | null | undefined>(undefined);
  const [confirmTargetSlot, setConfirmTargetSlot] = useState<DailyOutfitSlot | null>(null);
  const [showAddOutfitModal, setShowAddOutfitModal] = useState(false);
  const [isBriefingOpen, setIsBriefingOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);

  // Wear log context state
  const [eventTag, setEventTag] = useState('Casual');
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);

  // Add additional outfit modal state
  const [addEventTag, setAddEventTag] = useState('Date Night');
  const [addMarkWorn, setAddMarkWorn] = useState(false);

  // Build daily outfit slots: automatically start with just 1 outfit, or show all logs the user added for today
  const defaultOutfit = recommendations[0]?.outfit || allOutfits[0];
  const slots: DailyOutfitSlot[] =
    todayLogs.length > 0
      ? todayLogs.map((log) => {
          const outfit =
            allOutfits.find((o) => o.id === log.outfitId) ||
            recommendations.find((r) => r.outfit.id === log.outfitId)?.outfit;
          const rec = recommendations.find((r) => r.outfit.id === log.outfitId);
          return { key: log.id, log, outfit, rec };
        })
      : defaultOutfit
      ? [
          {
            key: 'default-slot',
            log: null,
            outfit: defaultOutfit,
            rec: recommendations[0]
          }
        ]
      : [];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelfieFile(file);
      setSelfiePreview(URL.createObjectURL(file));
    }
  };

  const openConfirmModal = (slot: DailyOutfitSlot) => {
    setConfirmTargetSlot(slot);
    setEventTag(slot.log?.eventTag || 'Casual');
    setSelfieFile(null);
    setSelfiePreview(slot.log?.photoUrl || null);
  };

  const handlePerformConfirm = async (tagChoice?: string, photo?: File) => {
    if (!confirmTargetSlot?.outfit) return;
    setIsConfirming(true);
    try {
      await onConfirmTodayWear(
        'worn',
        confirmTargetSlot.log ? undefined : confirmTargetSlot.outfit.id,
        tagChoice || eventTag,
        photo || selfieFile || undefined,
        confirmTargetSlot.log?.id
      );
      setConfirmTargetSlot(null);
      setSelfieFile(null);
      setSelfiePreview(null);
    } finally {
      setIsConfirming(false);
    }
  };

  const handleSwap = async (newOutfitId: string, targetLogId?: string | null) => {
    setIsConfirming(true);
    try {
      await onConfirmTodayWear('worn', newOutfitId, undefined, undefined, targetLogId ?? undefined);
      setSwapTargetLogId(undefined);
    } finally {
      setIsConfirming(false);
    }
  };

  const handleAddAnotherOutfit = async (outfitId: string) => {
    setIsConfirming(true);
    try {
      // If the user hasn't persisted their first outfit yet, save the default recommended outfit as Slot 1 first
      if (todayLogs.length === 0 && defaultOutfit) {
        await onPlanOutfit(defaultOutfit.id, undefined, 'planned');
      }
      await onPlanOutfit(outfitId, addEventTag.trim() || undefined, addMarkWorn ? 'worn' : 'planned');
      setShowAddOutfitModal(false);
      setAddEventTag('Date Night');
      setAddMarkWorn(false);
    } finally {
      setIsConfirming(false);
    }
  };

  const handleRemoveSlot = async (logId: string) => {
    setIsConfirming(true);
    try {
      await onRemoveTodayOutfit(logId);
    } finally {
      setIsConfirming(false);
    }
  };

  // Helper to format reason string with converted temperature
  const formatReasonText = (reason?: string) => {
    if (!reason) return '';
    if (tempUnit === 'F') {
      return reason.replace(/(\d+)°C/g, (_, num) => `${celsiusToFahrenheit(parseInt(num, 10))}°F`);
    }
    return reason;
  };

  const handleSeedSample = async () => {
    if (!onSeedSampleWardrobe) return;
    setIsSampleLoading(true);
    try {
      await onSeedSampleWardrobe();
    } finally {
      setIsSampleLoading(false);
    }
  };

  const handleClearSample = async () => {
    if (!onClearSampleWardrobe) return;
    setIsSampleLoading(true);
    try {
      await onClearSampleWardrobe();
    } finally {
      setIsSampleLoading(false);
    }
  };

  const hasLoggedWear = todayLogs.some((l) => l.status === 'worn') || allOutfits.some((o) => o.wearCount > 0);
  const showGettingStarted = allItems.length < 3 || allOutfits.length === 0;

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Sample Wardrobe Active Banner */}
      {hasSampleItems && onClearSampleWardrobe && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
            <span>
              <strong>Sample Wardrobe active</strong> — explore recommendations, Morning Briefing, CPW Economics, and Laundry Bin, then clear sample data whenever you're ready.
            </span>
          </div>
          <button
            type="button"
            onClick={handleClearSample}
            disabled={isSampleLoading}
            className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-xl transition-colors self-start sm:self-auto whitespace-nowrap disabled:opacity-50"
          >
            {isSampleLoading ? 'Clearing...' : 'Clear Sample Data'}
          </button>
        </div>
      )}

      {/* 1. Daily Header & Weather Banner */}
      <div className="bg-gradient-to-r from-stone-900 via-stone-800 to-stone-900 dark:from-stone-950 dark:via-stone-900 dark:to-stone-950 rounded-3xl p-6 md:p-8 text-white shadow-xl relative overflow-hidden border border-stone-800">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center space-x-2 text-amber-400 text-xs font-semibold uppercase tracking-wider mb-2">
              <Calendar className="w-4 h-4" />
              <span>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold font-serif">
              {slots.length > 1 ? `Today's Outfits (${slots.length} Events)` : "Today's Outfit & Daily Plan"}
            </h1>
            <p className="text-stone-300 dark:text-stone-400 text-sm mt-1 max-w-xl">
              Smart weather-adapted styling with automated wear tracking and rotation diversity.
            </p>
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                onClick={() => setIsBriefingOpen(true)}
                className="flex items-center space-x-2 px-3.5 py-1.5 bg-gradient-to-r from-amber-500/20 to-amber-600/30 hover:from-amber-500/30 hover:to-amber-600/40 text-amber-300 border border-amber-500/40 rounded-xl text-xs font-semibold backdrop-blur-xs transition-all shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>🌅 View Morning Briefing</span>
              </button>

              {allOutfits.length > 0 && (
                <button
                  onClick={() => setShowAddOutfitModal(true)}
                  className="flex items-center space-x-1.5 px-3.5 py-1.5 bg-white/10 hover:bg-white/20 text-white border border-white/15 rounded-xl text-xs font-semibold transition-all"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-300" />
                  <span>Add Outfit for Another Event</span>
                </button>
              )}
            </div>
          </div>

          {weather && (
            <div className="flex items-center space-x-4 bg-white/10 dark:bg-white/5 backdrop-blur-md px-5 py-3 rounded-2xl border border-white/10">
              <div className="p-3 bg-white/10 rounded-xl">
                {weather.isRaining ? (
                  <CloudRain className="w-8 h-8 text-blue-400 animate-pulse" />
                ) : (
                  <Sun className="w-8 h-8 text-amber-400" />
                )}
              </div>
              <div>
                <div className="text-2xl font-bold font-mono">
                  {formatTemp(weather.tempCurrentC, tempUnit)}
                </div>
                <div className="text-xs text-stone-300 dark:text-stone-400 font-medium">
                  {formatTemp(weather.tempLowC, tempUnit)} / {formatTemp(weather.tempHighC, tempUnit)} • {weather.description}
                </div>
                {weather.precipitationProbability > 0 && (
                  <div className="text-[11px] text-blue-300">
                    {weather.precipitationProbability}% precip chance
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2. Daily Outfit Slot Card(s) */}
      {slots.length > 0 ? (
        <div className="space-y-6">
          {slots.map((slot, index) => {
            const outfit = slot.outfit;
            if (!outfit) return null;
            const isAlreadyWorn = slot.log?.status === 'worn';

            return (
              <div
                key={slot.key}
                className="bg-white dark:bg-stone-900 rounded-3xl p-6 md:p-8 border border-stone-200 dark:border-stone-800 shadow-sm space-y-6 transition-colors"
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-stone-100 dark:border-stone-800 pb-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {slots.length > 1 && (
                        <span className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-200 bg-stone-100 dark:bg-stone-800 px-2.5 py-1 rounded-full border border-stone-200 dark:border-stone-700">
                          Outfit {index + 1}
                        </span>
                      )}
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 rounded-full border border-amber-200 dark:border-amber-800">
                        {outfit.occasion}
                      </span>
                      {isAlreadyWorn && (
                        <span className="flex items-center space-x-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-800">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Worn Today</span>
                        </span>
                      )}
                      {slot.log?.eventTag && (
                        <span className="text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 rounded-full border border-blue-200 dark:border-blue-800 flex items-center space-x-1">
                          <Tag className="w-3 h-3" />
                          <span>{slot.log.eventTag}</span>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center space-x-3 mt-2">
                      <h2 className="text-2xl font-bold text-stone-900 dark:text-stone-100 font-serif">{outfit.name}</h2>
                      {slot.log?.photoUrl && (
                        <a
                          href={slot.log.photoUrl}
                          target="_blank"
                          rel="noreferrer"
                          title="View Mirror Selfie"
                          className="w-8 h-8 rounded-lg overflow-hidden border border-amber-400 flex-shrink-0 hover:scale-105 transition-transform"
                        >
                          <img src={slot.log.photoUrl} alt="OOTD Selfie" className="w-full h-full object-cover" />
                        </a>
                      )}
                    </div>
                    {slot.rec?.reason && (
                      <p className="text-stone-500 dark:text-stone-400 text-sm mt-1 flex items-center space-x-1">
                        <Sparkles className="w-4 h-4 text-amber-500 flex-shrink-0" />
                        <span>{formatReasonText(slot.rec.reason)}</span>
                      </p>
                    )}
                  </div>

                  {/* Quick 1-Tap Action Buttons */}
                  <div className="flex items-center space-x-2 w-full sm:w-auto">
                    {!isAlreadyWorn ? (
                      <button
                        onClick={() => openConfirmModal(slot)}
                        disabled={isConfirming}
                        className="flex-1 sm:flex-initial flex items-center justify-center space-x-2 px-5 py-3 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white active:scale-95 text-white dark:text-stone-950 rounded-xl font-medium shadow-md transition-all disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 dark:text-emerald-600" />
                        <span>{isConfirming ? 'Confirming...' : "I'm Wearing This"}</span>
                      </button>
                    ) : (
                      <div className="flex items-center space-x-2 text-sm text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-4 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 font-medium">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Wear logged</span>
                      </div>
                    )}

                    <button
                      onClick={() => setSwapTargetLogId(slot.log?.id ?? null)}
                      title="Swap Outfit"
                      className="px-4 py-3 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 rounded-xl font-medium transition-colors flex items-center space-x-1"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span className="hidden sm:inline">Swap</span>
                    </button>

                    {slots.length > 1 && slot.log && (
                      <button
                        onClick={() => handleRemoveSlot(slot.log!.id)}
                        disabled={isConfirming}
                        title="Remove this outfit from today"
                        className="p-3 bg-stone-100 dark:bg-stone-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-stone-500 hover:text-red-600 dark:hover:text-red-400 rounded-xl transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Outfit Items Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {outfit.items?.map((item) => (
                    <div
                      key={item.id}
                      className="bg-stone-50 dark:bg-stone-800/60 rounded-2xl p-3 border border-stone-200 dark:border-stone-700 flex flex-col justify-between group hover:border-stone-300 dark:hover:border-stone-600 transition-all"
                    >
                      <div
                        onClick={() => {
                          const src = item.imageUrl || item.thumbnailUrl;
                          if (src) setLightbox({ src, alt: item.name });
                        }}
                        className={`w-full aspect-square rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 overflow-hidden flex items-center justify-center mb-3 ${
                          item.imageUrl || item.thumbnailUrl ? 'cursor-zoom-in' : ''
                        }`}
                      >
                        {item.thumbnailUrl || item.imageUrl ? (
                          <img
                            src={item.thumbnailUrl || item.imageUrl || ''}
                            alt={item.name}
                            className="w-full h-full object-contain p-2 group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <div className="text-stone-300 dark:text-stone-600 text-xs font-medium text-center p-2">
                            No Photo
                          </div>
                        )}
                      </div>

                      <div>
                        <span className="text-[10px] uppercase font-bold text-stone-400 dark:text-stone-500 tracking-wider">
                          {formatCategoryLabel(item.category)}
                        </span>
                        <h4 className="font-semibold text-stone-900 dark:text-stone-100 text-sm truncate">{item.name}</h4>
                        {item.brand && <p className="text-xs text-stone-500 dark:text-stone-400 truncate">{item.brand}</p>}

                        {/* Cleanliness / Wash progress meter */}
                        <div className="mt-2 pt-2 border-t border-stone-200 dark:border-stone-700 flex items-center justify-between text-[11px]">
                          <span className="text-stone-500 dark:text-stone-400">Wears:</span>
                          <span className={`font-mono font-bold ${
                            item.wearsSinceWash >= item.maxWearsBeforeWash ? 'text-red-600 dark:text-red-400' : 'text-stone-700 dark:text-stone-300'
                          }`}>
                            {item.wearsSinceWash} / {item.maxWearsBeforeWash}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Diversity & Cleanliness Rationale Badge (shown on first/recommended card) */}
                {index === 0 && (
                  <div className="bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl p-4 flex items-start space-x-3 text-xs text-amber-900 dark:text-amber-200">
                    <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span className="font-bold">Diversity & Cleanliness Verified</span>
                      <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                        All clothing items in this outfit are clean and below their maximum wash threshold.
                        {slot.rec?.daysSinceLastWorn !== null && slot.rec?.daysSinceLastWorn !== undefined ? (
                          <span> This combination was last worn <strong>{slot.rec.daysSinceLastWorn === 0 ? 'today' : `${slot.rec.daysSinceLastWorn} days ago`}</strong>, maintaining high wardrobe diversity.</span>
                        ) : (
                          <span> This combination is ready for its first documented wear!</span>
                        )}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Multi-Event Trigger Banner */}
          <div className="bg-stone-100/70 dark:bg-stone-900/60 border border-dashed border-stone-300 dark:border-stone-700 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-center sm:text-left">
              <p className="text-sm font-semibold text-stone-800 dark:text-stone-200">
                Have another event today?
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Add a second outfit for an evening dinner, workout, or special occasion.
              </p>
            </div>
            <button
              onClick={() => setShowAddOutfitModal(true)}
              className="px-4 py-2.5 bg-white dark:bg-stone-800 hover:bg-stone-50 dark:hover:bg-stone-700 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl text-xs font-semibold shadow-xs flex items-center space-x-1.5 transition-all"
            >
              <Plus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Add Another Outfit</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-stone-900 rounded-3xl p-8 md:p-10 border border-stone-200 dark:border-stone-800 space-y-6 shadow-sm">
          <div className="text-center space-y-2 max-w-lg mx-auto">
            <div className="w-14 h-14 bg-amber-50 dark:bg-amber-950/60 rounded-2xl flex items-center justify-center text-amber-600 dark:text-amber-400 mx-auto">
              <Sparkles className="w-7 h-7" />
            </div>
            <h3 className="text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">
              Welcome to Trousseau
            </h3>
            <p className="text-stone-500 dark:text-stone-400 text-sm">
              Follow these 3 quick steps to unlock weather-aware daily outfits, automatic laundry tracking, and cost-per-wear insights—or load a sample closet to try everything right now.
            </p>
          </div>

          {/* 3-Step Getting Started Checklist */}
          {showGettingStarted && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className={`p-4 rounded-2xl border ${
                allItems.length >= 3
                  ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                  : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700'
              } flex flex-col justify-between space-y-3`}>
                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span className="text-amber-700 dark:text-amber-400 uppercase tracking-wider">Step 1</span>
                    <span className="font-mono text-stone-500 dark:text-stone-400">{Math.min(allItems.length, 3)} / 3</span>
                  </div>
                  <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm">Add 3+ Clothes</h4>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                    Add a top, bottom, and shoes in Wardrobe. Photos and prices are optional.
                  </p>
                </div>
                <button
                  onClick={onGoToWardrobe}
                  className="w-full py-2 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-950 rounded-xl text-xs font-semibold transition-colors"
                >
                  {allItems.length >= 3 ? '✓ Added — View Wardrobe' : 'Add Clothes'}
                </button>
              </div>

              <div className={`p-4 rounded-2xl border ${
                allOutfits.length >= 1
                  ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                  : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700'
              } flex flex-col justify-between space-y-3`}>
                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span className="text-amber-700 dark:text-amber-400 uppercase tracking-wider">Step 2</span>
                    <span className="font-mono text-stone-500 dark:text-stone-400">{Math.min(allOutfits.length, 1)} / 1</span>
                  </div>
                  <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm">Build Your First Outfit</h4>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                    Combine your items into an outfit so Trousseau can recommend it daily.
                  </p>
                </div>
                <button
                  onClick={onGoToOutfitBuilder}
                  className="w-full py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-stone-700 rounded-xl text-xs font-semibold transition-colors"
                >
                  {allOutfits.length >= 1 ? '✓ Built — View Outfits' : 'Build an Outfit'}
                </button>
              </div>

              <div className={`p-4 rounded-2xl border ${
                hasLoggedWear
                  ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                  : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700'
              } flex flex-col justify-between space-y-3`}>
                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span className="text-amber-700 dark:text-amber-400 uppercase tracking-wider">Step 3</span>
                    <span className="font-mono text-stone-500 dark:text-stone-400">{hasLoggedWear ? '1 / 1' : '0 / 1'}</span>
                  </div>
                  <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm">Log Your First Wear</h4>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                    Tap "I'm Wearing This" to auto-track wear counts, laundry alerts, and CPW.
                  </p>
                </div>
                <div className="w-full py-2 text-center bg-stone-100/70 dark:bg-stone-900/50 text-stone-500 dark:text-stone-400 rounded-xl text-xs font-medium">
                  Unlocks after Step 2
                </div>
              </div>
            </div>
          )}

          {/* 1-Click Sample Wardrobe CTA */}
          {onSeedSampleWardrobe && !hasSampleItems && (
            <div className="pt-4 border-t border-stone-100 dark:border-stone-800 flex flex-col sm:flex-row items-center justify-between gap-3 bg-amber-50/60 dark:bg-amber-950/20 p-4 rounded-2xl border border-amber-200/70 dark:border-amber-900/50">
              <div className="text-center sm:text-left">
                <p className="text-sm font-bold text-amber-950 dark:text-amber-200">
                  Want to see Trousseau in action first?
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Load 9 sample garments and 4 pre-built outfits—you can clear them in one click anytime.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSeedSample}
                disabled={isSampleLoading}
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-sm transition-colors whitespace-nowrap disabled:opacity-50"
              >
                {isSampleLoading ? 'Loading Sample...' : '✨ Load Sample Wardrobe'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3. Alternative Recommendations for Today */}
      {recommendations.length > 1 && (
        <div className="space-y-4">
          <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100 flex items-center space-x-2">
            <span>Alternative Recommendations for Today</span>
            <span className="text-xs font-normal text-stone-500 dark:text-stone-400 font-sans">
              (Ranked by weather & rotation diversity)
            </span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recommendations.slice(1, 4).map((rec) => (
              <div
                key={rec.outfit.id}
                className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700 transition-all flex flex-col justify-between space-y-4 shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold uppercase text-stone-500 dark:text-stone-400 bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded">
                      {rec.outfit.occasion}
                    </span>
                    <span className="font-mono text-amber-700 dark:text-amber-400 font-semibold">
                      Score: {rec.score}
                    </span>
                  </div>
                  <h4 className="font-bold text-stone-900 dark:text-stone-100 mt-2">{rec.outfit.name}</h4>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 line-clamp-2">{formatReasonText(rec.reason)}</p>
                </div>

                {/* Items thumbnails preview */}
                <div className="flex -space-x-2 overflow-hidden py-1">
                  {rec.outfit.items?.slice(0, 4).map((it) => (
                    <div
                      key={it.id}
                      className="w-10 h-10 rounded-full border-2 border-white dark:border-stone-900 bg-stone-100 dark:bg-stone-800 overflow-hidden flex-shrink-0"
                    >
                      {it.thumbnailUrl ? (
                        <img src={it.thumbnailUrl} alt={it.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] text-stone-400">
                          {it.category[0].toUpperCase()}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <button
                  onClick={() => handleSwap(rec.outfit.id, todayLogs[0]?.id ?? null)}
                  className="w-full py-2 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 rounded-xl text-xs font-semibold transition-colors border border-stone-200 dark:border-stone-700 flex items-center justify-center space-x-1"
                >
                  <span>Select for Today</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Outfit Swapper Modal */}
      {swapTargetLogId !== undefined && (
        <div
          onClick={() => setSwapTargetLogId(undefined)}
          className="fixed inset-0 !mt-0 z-50 bg-stone-900/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-stone-900 rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl max-h-[85vh] flex flex-col border border-stone-200 dark:border-stone-800"
          >
            <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
              <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100">Choose a Different Outfit</h3>
              <button
                onClick={() => setSwapTargetLogId(undefined)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-300 text-sm font-semibold"
              >
                Cancel
              </button>
            </div>

            <div className="overflow-y-auto space-y-3 flex-1 pr-1">
              {allOutfits.map((outfit) => (
                <div
                  key={outfit.id}
                  onClick={() => handleSwap(outfit.id, swapTargetLogId)}
                  className="p-3.5 rounded-2xl border border-stone-200 dark:border-stone-700 hover:border-amber-500 hover:bg-amber-50/40 dark:hover:bg-amber-950/20 cursor-pointer transition-all flex items-center justify-between"
                >
                  <div>
                    <span className="text-[10px] uppercase font-bold text-stone-400 dark:text-stone-500">{outfit.occasion}</span>
                    <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm">{outfit.name}</h4>
                    <p className="text-xs text-stone-500 dark:text-stone-400">{outfit.items?.length || 0} items</p>
                  </div>
                  <button className="px-3 py-1.5 bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 text-xs font-medium rounded-lg">
                    Wear
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Additional Outfit for Another Event Modal */}
      {showAddOutfitModal && (
        <div
          onClick={() => setShowAddOutfitModal(false)}
          className="fixed inset-0 !mt-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-stone-900 rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl max-h-[88vh] flex flex-col border border-stone-200 dark:border-stone-800"
          >
            <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Multi-Event Day
                </span>
                <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100">
                  Add Another Outfit for Today
                </h3>
              </div>
              <button
                onClick={() => setShowAddOutfitModal(false)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Event / Setting selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center space-x-1.5">
                <Tag className="w-3.5 h-3.5 text-stone-400" />
                <span>What event is this outfit for?</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {EVENT_TAG_PRESETS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setAddEventTag(tag)}
                    className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition-colors ${
                      addEventTag === tag
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={addEventTag}
                onChange={(e) => setAddEventTag(e.target.value)}
                placeholder="Or enter a custom event (e.g. Evening Gala, Dinner)..."
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {/* Planned vs Worn toggle */}
            <label className="flex items-center space-x-2 text-xs text-stone-600 dark:text-stone-300 cursor-pointer">
              <input
                type="checkbox"
                checked={addMarkWorn}
                onChange={(e) => setAddMarkWorn(e.target.checked)}
                className="rounded border-stone-300 text-amber-600 focus:ring-amber-500"
              />
              <span>Mark as already worn now (updates wear counts immediately)</span>
            </label>

            {/* Outfit picker */}
            <div className="overflow-y-auto space-y-2.5 flex-1 pr-1">
              {allOutfits.map((outfit) => (
                <div
                  key={outfit.id}
                  onClick={() => !isConfirming && handleAddAnotherOutfit(outfit.id)}
                  className="p-3.5 rounded-2xl border border-stone-200 dark:border-stone-700 hover:border-amber-500 hover:bg-amber-50/40 dark:hover:bg-amber-950/20 cursor-pointer transition-all flex items-center justify-between"
                >
                  <div>
                    <span className="text-[10px] uppercase font-bold text-stone-400 dark:text-stone-500">{outfit.occasion}</span>
                    <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm">{outfit.name}</h4>
                    <p className="text-xs text-stone-500 dark:text-stone-400">{outfit.items?.length || 0} items</p>
                  </div>
                  <button
                    type="button"
                    disabled={isConfirming}
                    className="px-3 py-1.5 bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 text-xs font-medium rounded-lg"
                  >
                    Add
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Wear & Event Tag / Selfie Modal */}
      {confirmTargetSlot?.outfit && (
        <div
          onClick={() => setConfirmTargetSlot(null)}
          className="fixed inset-0 !mt-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-stone-900 rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-stone-200 dark:border-stone-800"
          >
            <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Log Today's Look
                </span>
                <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100">
                  {confirmTargetSlot.outfit.name}
                </h3>
              </div>
              <button
                onClick={() => setConfirmTargetSlot(null)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Event Tag */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center justify-between">
                <span className="flex items-center space-x-1.5">
                  <Tag className="w-3.5 h-3.5 text-stone-400" />
                  <span>Event / Setting</span>
                </span>
                <span className="text-[10px] text-amber-600 dark:text-amber-400">
                  Protects against repeats
                </span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {EVENT_TAG_PRESETS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setEventTag(tag)}
                    className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition-colors ${
                      eventTag === tag
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Tagging "{eventTag}" ensures Trousseau won't suggest this same outfit for {eventTag} again for 14 days.
              </p>
            </div>

            {/* OOTD Mirror Selfie */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center space-x-1.5">
                <Camera className="w-3.5 h-3.5 text-stone-400" />
                <span>OOTD Mirror Selfie (Optional)</span>
              </label>

              {selfiePreview ? (
                <div className="relative w-full h-36 rounded-2xl overflow-hidden bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 flex items-center justify-center">
                  <img src={selfiePreview} alt="Selfie Preview" className="w-full h-full object-cover" />
                  <label className="absolute bottom-2 right-2 px-3 py-1 bg-stone-900/80 hover:bg-stone-900 text-white text-xs font-medium rounded-lg cursor-pointer flex items-center space-x-1">
                    <Upload className="w-3 h-3" />
                    <span>Change</span>
                    <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                  </label>
                </div>
              ) : (
                <label className="w-full h-20 border-2 border-dashed border-stone-200 dark:border-stone-700 rounded-2xl flex flex-col items-center justify-center text-stone-400 hover:border-amber-500 hover:bg-amber-50/20 dark:hover:bg-amber-950/10 cursor-pointer transition-all">
                  <Camera className="w-4 h-4 mb-0.5 text-stone-400" />
                  <span className="text-[11px] font-medium">Add Mirror Selfie</span>
                  <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                </label>
              )}
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              <button
                type="button"
                onClick={() => handlePerformConfirm('Casual')}
                disabled={isConfirming}
                className="flex-1 py-2.5 px-3 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 text-xs font-semibold rounded-xl transition-colors"
              >
                Quick Log (Casual)
              </button>
              <button
                type="button"
                onClick={() => handlePerformConfirm(eventTag)}
                disabled={isConfirming}
                className="flex-1 py-2.5 px-4 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-950 text-xs font-semibold rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>{isConfirming ? 'Saving...' : 'Confirm & Log Look'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Morning Style Briefing Modal */}
      <MorningBriefingModal
        isOpen={isBriefingOpen}
        onClose={() => setIsBriefingOpen(false)}
        tempUnit={tempUnit}
        onWearOutfit={(outfitId) => handleSwap(outfitId, todayLogs[0]?.id ?? null)}
        onGoToLaundry={onGoToLaundry}
      />

      <ImageLightbox
        src={lightbox?.src || null}
        alt={lightbox?.alt}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
};
