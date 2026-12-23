import React, { useState, useEffect } from 'react';
import {
  Sun,
  CloudRain,
  Sparkles,
  Shirt,
  WashingMachine,
  Copy,
  Check,
  X,
  Umbrella,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import type { DailyBriefing, TemperatureUnit } from '@trousseau/shared';
import { formatTemp, formatCategoryLabel } from '@trousseau/shared';
import { ApiClient } from '../api/client.js';
import { ImageLightbox } from './ImageLightbox.js';

interface MorningBriefingModalProps {
  isOpen: boolean;
  onClose: () => void;
  tempUnit: TemperatureUnit;
  onWearOutfit?: (outfitId: string) => void;
  onGoToLaundry?: () => void;
}

export const MorningBriefingModal: React.FC<MorningBriefingModalProps> = ({
  isOpen,
  onClose,
  tempUnit,
  onWearOutfit,
  onGoToLaundry
}) => {
  const [briefing, setBriefing] = useState<DailyBriefing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadBriefing();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !lightbox) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, lightbox, onClose]);

  const loadBriefing = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ApiClient.getDailyBriefing();
      setBriefing(res.briefing);
    } catch (err: any) {
      setError(err?.message || 'Failed to generate daily briefing');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!briefing) return;
    try {
      await navigator.clipboard.writeText(briefing.markdownSummary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // fallback
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 !mt-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-stone-900 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-stone-200 dark:border-stone-800 transition-colors"
      >
        {/* Sticky Header */}
        <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 px-6 py-4 sm:px-8 sm:py-5 flex-shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-amber-300 dark:from-amber-600 dark:to-amber-400 flex items-center justify-center text-white shadow-md shadow-amber-500/20">
              <Sun className="w-5 h-5 text-stone-950" />
            </div>
            <div>
              <h2 className="text-xl font-bold font-serif text-stone-900 dark:text-stone-100">
                Morning Style Briefing
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close briefing"
            className="p-2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto flex-1 px-6 py-5 sm:px-8 sm:py-6">

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center space-y-3">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-600" />
            <p className="text-sm text-stone-500 dark:text-stone-400">Analyzing weather & closet inventory...</p>
          </div>
        ) : error ? (
          <div className="py-8 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-red-500 mx-auto" />
            <p className="text-sm text-red-600 dark:text-red-400 font-medium">{error}</p>
            <button
              onClick={loadBriefing}
              className="px-4 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 text-xs font-semibold rounded-xl"
            >
              Retry
            </button>
          </div>
        ) : briefing ? (
          <div className="space-y-6">
            {/* Greeting */}
            <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl p-4 flex items-center space-x-3 text-amber-900 dark:text-amber-200">
              <Sparkles className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <p className="text-sm font-medium">{briefing.greeting}</p>
            </div>

            {/* Weather & Umbrella Alert */}
            <div className="bg-stone-50 dark:bg-stone-800/50 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="p-2.5 bg-white dark:bg-stone-900 rounded-xl shadow-xs border border-stone-200 dark:border-stone-700">
                    {briefing.isRaining ? (
                      <CloudRain className="w-6 h-6 text-blue-500" />
                    ) : (
                      <Sun className="w-6 h-6 text-amber-500" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-baseline space-x-2">
                      <span className="text-xl font-bold font-mono text-stone-900 dark:text-stone-100">
                        {formatTemp(briefing.tempCurrentC, tempUnit)}
                      </span>
                      <span className="text-xs text-stone-500 dark:text-stone-400">
                        ({formatTemp(briefing.tempLowC, tempUnit)} - {formatTemp(briefing.tempHighC, tempUnit)})
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-300 font-medium capitalize">
                      {briefing.weatherSummary}
                    </p>
                  </div>
                </div>
                {briefing.isRaining && (
                  <span className="text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-3 py-1 rounded-full border border-blue-200 dark:border-blue-800 flex items-center space-x-1">
                    <Umbrella className="w-3.5 h-3.5" />
                    <span>Rain Expected</span>
                  </span>
                )}
              </div>

              {briefing.umbrellaNeeded && (
                <div className="mt-2 text-xs text-blue-800 dark:text-blue-200 bg-blue-50/80 dark:bg-blue-950/40 p-2.5 rounded-xl border border-blue-200/80 dark:border-blue-800/60 flex items-center space-x-2">
                  <Umbrella className="w-4 h-4 text-blue-500 flex-shrink-0" />
                  <span><strong>Umbrella Alert:</strong> Rain is forecasted today. Grab an umbrella or a waterproof coat!</span>
                </div>
              )}
            </div>

            {/* Recommended Outfit of the Day */}
            {briefing.recommendedOutfit ? (
              <div className="border border-stone-200 dark:border-stone-700 rounded-2xl p-4 sm:p-5 space-y-4 bg-white dark:bg-stone-900/60">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-0.5 rounded-md border border-amber-200 dark:border-amber-800">
                      Top Recommendation
                    </span>
                    <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100 mt-1">
                      {briefing.recommendedOutfit.name}
                    </h3>
                  </div>
                  {onWearOutfit && (
                    <button
                      onClick={() => {
                        onWearOutfit(briefing.recommendedOutfit!.id);
                        onClose();
                      }}
                      className="px-4 py-2 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-950 text-xs font-semibold rounded-xl shadow-xs flex items-center space-x-1.5 transition-all"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      <span>Wear This Today</span>
                    </button>
                  )}
                </div>

                {briefing.recommendationReason && (
                  <p className="text-xs text-stone-600 dark:text-stone-300 italic">
                    "{briefing.recommendationReason}"
                  </p>
                )}

                {/* Items preview */}
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5 pt-1">
                  {briefing.recommendedOutfit.items?.map((item) => (
                    <div
                      key={item.id}
                      className="bg-stone-50 dark:bg-stone-800/60 rounded-xl p-2 border border-stone-200 dark:border-stone-700 text-center"
                    >
                      <div
                        onClick={() => {
                          const src = item.imageUrl || item.thumbnailUrl;
                          if (src) setLightbox({ src, alt: item.name });
                        }}
                        className={`w-full aspect-square rounded-lg bg-white dark:bg-stone-900 overflow-hidden mb-1 flex items-center justify-center ${
                          item.imageUrl || item.thumbnailUrl ? 'cursor-zoom-in' : ''
                        }`}
                      >
                        {item.thumbnailUrl || item.imageUrl ? (
                          <img
                            src={item.thumbnailUrl || item.imageUrl || ''}
                            alt={item.name}
                            className="w-full h-full object-contain p-1 hover:scale-105 transition-transform"
                          />
                        ) : (
                          <Shirt className="w-5 h-5 text-stone-300 dark:text-stone-600" />
                        )}
                      </div>
                      <p className="text-[11px] font-semibold text-stone-800 dark:text-stone-200 truncate">
                        {item.name}
                      </p>
                      <p className="text-[9px] text-stone-400">{formatCategoryLabel(item.category)}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-center py-4 text-xs text-stone-500 dark:text-stone-400">
                No outfits currently created. Build outfits in the Outfits tab to receive custom daily picks.
              </div>
            )}

            {/* Laundry Alert Bar */}
            <div className={`p-4 rounded-2xl border flex items-center justify-between text-xs ${
              briefing.laundryAlertCount > 0
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200'
                : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
            }`}>
              <div className="flex items-center space-x-3">
                <WashingMachine className="w-5 h-5 flex-shrink-0" />
                <div>
                  {briefing.laundryAlertCount > 0 ? (
                    <p className="font-semibold">
                      Laundry Notice: {briefing.laundryAlertCount} item{briefing.laundryAlertCount === 1 ? '' : 's'} need washing!
                    </p>
                  ) : (
                    <p className="font-semibold">Laundry Clear: All active garments are clean and ready to wear.</p>
                  )}
                </div>
              </div>
              {briefing.laundryAlertCount > 0 && onGoToLaundry && (
                <button
                  onClick={() => {
                    onGoToLaundry();
                    onClose();
                  }}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-medium text-xs transition-colors"
                >
                  View Bin
                </button>
              )}
            </div>

            {/* Stylist Tip */}
            <div className="bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center space-x-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Daily Stylist Tip</span>
              </div>
              <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                {briefing.closetTip}
              </p>
            </div>

            {/* Copy / Export Action */}
            <div className="flex items-center justify-between pt-2 border-t border-stone-100 dark:border-stone-800">
              <span className="text-xs text-stone-400">
                Sync with morning automations or notes
              </span>
              <button
                onClick={handleCopyMarkdown}
                className="flex items-center space-x-1.5 px-4 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 text-xs font-semibold rounded-xl transition-colors border border-stone-200 dark:border-stone-700"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-500" />
                    <span>Copied Markdown!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-stone-500" />
                    <span>Copy Notification Text</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : null}
        </div>
      </div>

      <ImageLightbox
        src={lightbox?.src || null}
        alt={lightbox?.alt}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
};
