import React, { useState, useEffect } from 'react';
import {
  Luggage,
  Calendar,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  WashingMachine,
  Plus,
  Trash2,
  MapPin,
  Clock,
  ArrowRight,
  Shirt,
  CheckSquare,
  Square,
  X
} from 'lucide-react';
import type { Trip, ClothingItem, TripCapsuleRecommendation } from '@trousseau/shared';
import { ApiClient } from '../api/client.js';

interface PackingPlannerProps {
  items: ClothingItem[];
  onWashItem: (id: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export const PackingPlanner: React.FC<PackingPlannerProps> = ({
  items,
  onWashItem,
  onRefresh
}) => {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // New Trip Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 4);
    return d.toISOString().split('T')[0];
  });
  const [tripNotes, setTripNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Capsule generator state
  const [isGenerating, setIsGenerating] = useState(false);
  const [capsuleRec, setCapsuleRec] = useState<TripCapsuleRecommendation | null>(null);

  useEffect(() => {
    loadTrips();
  }, []);

  const loadTrips = async () => {
    setLoading(true);
    try {
      const res = await ApiClient.getTrips();
      setTrips(res.trips);
      if (res.trips.length > 0 && !selectedTripId) {
        setSelectedTripId(res.trips[0].id);
      }
    } catch (err) {
      console.error('Failed to load trips:', err);
    } finally {
      setLoading(false);
    }
  };

  const getTripDuration = (startStr: string, endStr: string) => {
    const start = new Date(`${startStr}T00:00:00`).getTime();
    const end = new Date(`${endStr}T00:00:00`).getTime();
    const diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24));
    return Math.max(1, diffDays + 1);
  };

  const selectedTrip = trips.find((t) => t.id === selectedTripId) || trips[0] || null;

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!destination || !startDate || !endDate) return;
    setIsSubmitting(true);
    try {
      const res = await ApiClient.createTrip({
        name: destination,
        destination,
        startDate,
        endDate,
        itemIds: [],
        packedItemIds: [],
        notes: tripNotes || undefined
      });
      setShowCreateModal(false);
      setDestination('');
      setTripNotes('');
      await loadTrips();
      setSelectedTripId(res.trip.id);
    } catch (err) {
      console.error('Failed to create trip:', err);
      alert('Failed to create trip');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTrip = async (tripId: string) => {
    if (!confirm('Are you sure you want to delete this trip and packing list?')) return;
    try {
      await ApiClient.deleteTrip(tripId);
      await loadTrips();
      if (selectedTripId === tripId) {
        setSelectedTripId(null);
        setCapsuleRec(null);
      }
    } catch (err) {
      console.error('Failed to delete trip:', err);
    }
  };

  const handleGenerateCapsule = async () => {
    if (!selectedTrip) return;
    setIsGenerating(true);
    try {
      const durationDays = getTripDuration(selectedTrip.startDate, selectedTrip.endDate);
      const res = await ApiClient.generateCapsule(durationDays);
      setCapsuleRec(res.recommendation);
    } catch (err) {
      console.error('Failed to generate capsule:', err);
      alert('Failed to generate capsule recommendation.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyCapsuleToTrip = async () => {
    if (!selectedTrip || !capsuleRec) return;
    try {
      const newItems = Array.from(new Set([...selectedTrip.itemIds, ...capsuleRec.recommendedItems.map((i) => i.id)]));
      const res = await ApiClient.updateTrip(selectedTrip.id, {
        itemIds: newItems
      });
      setTrips((prev) => prev.map((t) => (t.id === res.trip.id ? res.trip : t)));
      setCapsuleRec(null);
    } catch (err) {
      console.error('Failed to save capsule to trip:', err);
    }
  };

  const handleTogglePacked = async (itemId: string) => {
    if (!selectedTrip) return;
    const isPacked = selectedTrip.packedItemIds.includes(itemId);
    const updatedPacked = isPacked
      ? selectedTrip.packedItemIds.filter((id) => id !== itemId)
      : [...selectedTrip.packedItemIds, itemId];

    // Optimistic update
    setTrips((prev) =>
      prev.map((t) => (t.id === selectedTrip.id ? { ...t, packedItemIds: updatedPacked } : t))
    );

    try {
      await ApiClient.updateTrip(selectedTrip.id, {
        packedItemIds: updatedPacked
      });
    } catch (err) {
      console.error('Failed to update packing status:', err);
      await loadTrips();
    }
  };

  const handleRemoveItemFromTrip = async (itemId: string) => {
    if (!selectedTrip) return;
    const updatedItemIds = selectedTrip.itemIds.filter((id) => id !== itemId);
    const updatedPacked = selectedTrip.packedItemIds.filter((id) => id !== itemId);

    setTrips((prev) =>
      prev.map((t) =>
        t.id === selectedTrip.id
          ? { ...t, itemIds: updatedItemIds, packedItemIds: updatedPacked }
          : t
      )
    );

    try {
      await ApiClient.updateTrip(selectedTrip.id, {
        itemIds: updatedItemIds,
        packedItemIds: updatedPacked
      });
    } catch (err) {
      console.error('Failed to remove item:', err);
      await loadTrips();
    }
  };

  const handleWashDirtyItem = async (itemId: string) => {
    try {
      await onWashItem(itemId);
      await onRefresh();
      // Update local capsule dirty list if present
      if (capsuleRec) {
        setCapsuleRec({
          ...capsuleRec,
          dirtyItems: capsuleRec.dirtyItems.filter((i) => i.id !== itemId),
          dirtyItemCount: Math.max(0, capsuleRec.dirtyItemCount - 1)
        });
      }
    } catch (err) {
      console.error('Failed to wash item:', err);
    }
  };

  // Group trip items by category
  const tripItems = selectedTrip
    ? selectedTrip.itemIds.map((id) => items.find((i) => i.id === id)).filter(Boolean) as ClothingItem[]
    : [];

  const packedCount = selectedTrip ? selectedTrip.packedItemIds.length : 0;
  const totalTripCount = tripItems.length;
  const progressPercent = totalTripCount > 0 ? Math.round((packedCount / totalTripCount) * 100) : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {/* Header Banner */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl p-6 md:p-8 border border-stone-200 dark:border-stone-800 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 transition-colors">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Luggage className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">
              Smart Packing & Capsule Wardrobe
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-0.5">
              Generate minimal high-versatility travel capsules and track packed items with laundry warnings.
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="px-5 py-2.5 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-950 text-xs sm:text-sm font-semibold rounded-xl shadow-xs flex items-center space-x-2 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>New Trip</span>
        </button>
      </div>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Left Column: Trips List */}
        <div className="space-y-4">
          <h2 className="text-sm font-bold font-serif uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Your Trips ({trips.length})
          </h2>

          {loading ? (
            <div className="text-xs text-stone-400 py-6 text-center">Loading trips...</div>
          ) : trips.length === 0 ? (
            <div className="p-6 rounded-2xl border-2 border-dashed border-stone-200 dark:border-stone-800 text-center space-y-2">
              <p className="text-xs text-stone-500 dark:text-stone-400">No trips planned yet.</p>
              <button
                onClick={() => setShowCreateModal(true)}
                className="text-xs text-amber-600 dark:text-amber-400 font-semibold"
              >
                + Plan a Trip
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {trips.map((trip) => {
                const isSelected = selectedTrip?.id === trip.id;
                return (
                  <div
                    key={trip.id}
                    onClick={() => {
                      setSelectedTripId(trip.id);
                      setCapsuleRec(null);
                    }}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between group ${
                      isSelected
                        ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 shadow-xs'
                        : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-stone-300 dark:hover:border-stone-700'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center space-x-1.5 text-xs font-bold text-stone-900 dark:text-stone-100">
                        <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span className="truncate max-w-[150px]">{trip.destination}</span>
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center space-x-1">
                        <Clock className="w-3 h-3" />
                        <span>{getTripDuration(trip.startDate, trip.endDate)} days</span>
                        <span>•</span>
                        <span>{trip.itemIds.length} items</span>
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteTrip(trip.id);
                      }}
                      className="p-1.5 text-stone-300 hover:text-red-500 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                      title="Delete Trip"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 3 Columns: Active Trip Details, Generator & Checklist */}
        <div className="lg:col-span-3 space-y-6">
          {selectedTrip ? (
            <>
              {/* Trip Overview Card */}
              <div className="bg-white dark:bg-stone-900 rounded-3xl p-6 border border-stone-200 dark:border-stone-800 shadow-sm space-y-5 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 dark:border-stone-800 pb-4">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
                        {getTripDuration(selectedTrip.startDate, selectedTrip.endDate)}-Day Trip
                      </span>
                    </div>
                    <h2 className="text-2xl font-bold font-serif text-stone-900 dark:text-stone-100 mt-1">
                      {selectedTrip.destination}
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      {new Date(`${selectedTrip.startDate}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                      {' - '}
                      {new Date(`${selectedTrip.endDate}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                  </div>

                  <button
                    onClick={handleGenerateCapsule}
                    disabled={isGenerating}
                    className="px-5 py-2.5 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-700 hover:to-amber-600 active:scale-95 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-md transition-all flex items-center space-x-2 disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{isGenerating ? 'Minimizing Capsule...' : 'Generate Smart Capsule'}</span>
                  </button>
                </div>

                {/* Packing Progress Bar */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-stone-700 dark:text-stone-300">
                      Suitcase Packing Progress
                    </span>
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                      {packedCount} / {totalTripCount} packed ({progressPercent}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-stone-100 dark:bg-stone-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Capsule Generator Recommendation Banner (if generated) */}
              {capsuleRec && (
                <div className="bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-3xl p-6 space-y-5 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        AI Minimizer Algorithm
                      </span>
                      <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100 mt-0.5">
                        Suggested {capsuleRec.recommendedItems.length}-Piece Capsule
                      </h3>
                      <p className="text-xs text-stone-600 dark:text-stone-300 mt-1">
                        {capsuleRec.rationale}
                      </p>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => setCapsuleRec(null)}
                        className="px-3 py-1.5 text-xs text-stone-500 hover:text-stone-700 rounded-lg"
                      >
                        Dismiss
                      </button>
                      <button
                        onClick={handleApplyCapsuleToTrip}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-xl shadow-xs flex items-center space-x-1.5 transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Add All to Packing List</span>
                      </button>
                    </div>
                  </div>

                  {/* Dirty Laundry Warning in Capsule */}
                  {capsuleRec.dirtyItems.length > 0 && (
                    <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-2xl p-4 text-xs text-red-900 dark:text-red-200 space-y-2">
                      <div className="flex items-center space-x-2 font-bold text-red-700 dark:text-red-300">
                        <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                        <span>
                          Dirty Garment Alert: {capsuleRec.dirtyItems.length} recommended piece(s) are currently in the laundry bin!
                        </span>
                      </div>
                      <p className="text-[11px] text-red-600 dark:text-red-300">
                        Wash these items before packing so they are fresh for your departure:
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {capsuleRec.dirtyItems.map((dirtyItem) => (
                          <div
                            key={dirtyItem.id}
                            className="bg-white dark:bg-stone-900 rounded-xl px-3 py-1.5 border border-red-200 dark:border-red-800 flex items-center space-x-2 shadow-xs"
                          >
                            <span className="font-semibold text-stone-800 dark:text-stone-200">
                              {dirtyItem.name}
                            </span>
                            <button
                              onClick={() => handleWashDirtyItem(dirtyItem.id)}
                              className="px-2 py-0.5 bg-red-100 hover:bg-red-200 dark:bg-red-900 dark:hover:bg-red-800 text-red-800 dark:text-red-100 text-[10px] font-bold rounded flex items-center space-x-1"
                            >
                              <WashingMachine className="w-3 h-3" />
                              <span>Wash Now</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Capsule Items Preview */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                    {capsuleRec.recommendedItems.map((item) => (
                      <div
                        key={item.id}
                        className="bg-white dark:bg-stone-900 rounded-2xl p-2.5 border border-amber-200/60 dark:border-amber-900/40 text-center"
                      >
                        <div className="w-full aspect-square rounded-xl bg-stone-50 dark:bg-stone-800 overflow-hidden mb-2 flex items-center justify-center">
                          {item.thumbnailUrl || item.imageUrl ? (
                            <img
                              src={item.thumbnailUrl || item.imageUrl || ''}
                              alt={item.name}
                              className="w-full h-full object-contain p-1"
                            />
                          ) : (
                            <Shirt className="w-5 h-5 text-stone-300" />
                          )}
                        </div>
                        <p className="text-[11px] font-semibold text-stone-900 dark:text-stone-100 truncate">
                          {item.name}
                        </p>
                        <p className="text-[9px] uppercase font-bold text-stone-400">{item.category}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Interactive Suitcase Packing Checklist */}
              <div className="bg-white dark:bg-stone-900 rounded-3xl p-6 border border-stone-200 dark:border-stone-800 shadow-sm space-y-5 transition-colors">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100 flex items-center space-x-2">
                    <span>Suitcase Packing Checklist</span>
                    <span className="text-xs font-normal text-stone-500 font-sans">
                      ({packedCount} of {totalTripCount} packed)
                    </span>
                  </h3>
                </div>

                {tripItems.length === 0 ? (
                  <div className="py-12 text-center space-y-3">
                    <Luggage className="w-10 h-10 text-stone-300 dark:text-stone-700 mx-auto" />
                    <p className="text-sm text-stone-500 dark:text-stone-400">
                      No items packed yet. Click "Generate Smart Capsule" above to automatically select your travel wardrobe!
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {tripItems.map((item) => {
                      const isPacked = selectedTrip.packedItemIds.includes(item.id);
                      const isDirty = item.status === 'needs_wash' || item.wearsSinceWash >= item.maxWearsBeforeWash;

                      return (
                        <div
                          key={item.id}
                          className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between group ${
                            isPacked
                              ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                              : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700'
                          }`}
                        >
                          <div className="flex items-center space-x-3 min-w-0">
                            {/* Checkbox */}
                            <button
                              onClick={() => handleTogglePacked(item.id)}
                              className="text-stone-400 hover:text-emerald-600 transition-colors flex-shrink-0"
                            >
                              {isPacked ? (
                                <CheckSquare className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Square className="w-5 h-5 text-stone-400" />
                              )}
                            </button>

                            {/* Thumbnail */}
                            <div className="w-10 h-10 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 overflow-hidden flex items-center justify-center flex-shrink-0">
                              {item.thumbnailUrl || item.imageUrl ? (
                                <img
                                  src={item.thumbnailUrl || item.imageUrl || ''}
                                  alt={item.name}
                                  className="w-full h-full object-contain p-0.5"
                                />
                              ) : (
                                <Shirt className="w-4 h-4 text-stone-300" />
                              )}
                            </div>

                            {/* Item info */}
                            <div className="min-w-0">
                              <p className={`text-xs font-semibold truncate ${
                                isPacked ? 'line-through text-stone-400 dark:text-stone-500' : 'text-stone-900 dark:text-stone-100'
                              }`}>
                                {item.name}
                              </p>
                              <div className="flex items-center space-x-2 text-[10px]">
                                <span className="uppercase text-stone-400">{item.category}</span>
                                {isDirty && (
                                  <span className="text-red-600 dark:text-red-400 font-bold flex items-center space-x-0.5">
                                    <AlertTriangle className="w-2.5 h-2.5" />
                                    <span>Needs Wash</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Quick Actions */}
                          <div className="flex items-center space-x-1 flex-shrink-0">
                            {isDirty && (
                              <button
                                onClick={() => handleWashDirtyItem(item.id)}
                                title="Wash garment"
                                className="p-1.5 bg-red-100 hover:bg-red-200 dark:bg-red-900/60 text-red-700 dark:text-red-200 rounded-lg text-[10px] font-bold"
                              >
                                <WashingMachine className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => handleRemoveItemFromTrip(item.id)}
                              title="Remove from suitcase"
                              className="p-1.5 text-stone-300 hover:text-red-500 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-12 text-center space-y-3 bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800">
              <Luggage className="w-12 h-12 text-amber-500 mx-auto" />
              <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100">
                Select or Plan a Trip
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
                Create a trip to Tokyo, Paris, or a weekend getaway to start generating optimized minimal capsules.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* New Trip Modal */}
      {showCreateModal && (
        <div
          onClick={() => setShowCreateModal(false)}
          className="fixed inset-0 !mt-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateTrip}
            className="bg-white dark:bg-stone-900 rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl border border-stone-200 dark:border-stone-800"
          >
            <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
              <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100">
                Plan a New Trip
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-stone-400 hover:text-stone-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                Destination
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Kyoto, Japan or Aspen Ski Trip"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Start Date
                </label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  End Date
                </label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                Notes / Occasion
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Business conference with evening dinners"
                value={tripNotes}
                onChange={(e) => setTripNotes(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs font-semibold text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-950 text-xs font-semibold rounded-xl shadow-xs disabled:opacity-50 transition-all"
              >
                {isSubmitting ? 'Creating...' : 'Create Trip'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
