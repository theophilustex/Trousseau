import React, { useState, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Camera,
  Tag,
  CheckCircle2,
  Clock,
  Shirt,
  X,
  Upload,
  Sparkles,
  Layers,
  Plus,
  Trash2
} from 'lucide-react';
import type { WearLog, Outfit, ClothingItem, TemperatureUnit } from '@trousseau/shared';
import { ApiClient } from '../api/client.js';

interface StyleCalendarProps {
  outfits: Outfit[];
  items: ClothingItem[];
  tempUnit: TemperatureUnit;
  onRefresh: () => Promise<void>;
}

const COMMON_EVENT_TAGS = [
  'Work',
  'Date Night',
  'Casual',
  'Formal',
  'Gym / Workout',
  'Party',
  'Travel',
  'Business Casual'
];

export const StyleCalendar: React.FC<StyleCalendarProps> = ({
  outfits,
  items,
  tempUnit,
  onRefresh
}) => {
  const [logs, setLogs] = useState<WearLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(() => new Date());
  
  // Selected day for inspection/editing
  const [selectedDayStr, setSelectedDayStr] = useState<string | null>(null);
  const [editingLog, setEditingLog] = useState<WearLog | null>(null);
  
  // Day editing state
  const [selectedOutfitId, setSelectedOutfitId] = useState<string>('');
  const [selectedEventTag, setSelectedEventTag] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    loadLogs();
  }, []);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await ApiClient.getWearHistory(100);
      setLogs(res.logs);
    } catch (err) {
      console.error('Failed to load wear history:', err);
    } finally {
      setLoading(false);
    }
  };

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth(); // 0-indexed

  const prevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const goToToday = () => {
    setCurrentDate(new Date());
  };

  // Calendar math
  const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 is Sunday
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayStr = new Date().toISOString().split('T')[0];

  // Map of date string 'YYYY-MM-DD' -> WearLog[]
  const logsByDate = React.useMemo(() => {
    const map = new Map<string, WearLog[]>();
    logs.forEach((log) => {
      const list = map.get(log.date) || [];
      list.push(log);
      map.set(log.date, list);
    });
    return map;
  }, [logs]);

  const selectExistingLog = (log: WearLog) => {
    setEditingLog(log);
    setSelectedOutfitId(log.outfitId || (outfits[0]?.id ?? ''));
    setSelectedEventTag(log.eventTag || '');
    setNotes(log.notes || '');
    setSelfieFile(null);
    setSelfiePreview(log.photoUrl || null);
  };

  const startNewLogForSelectedDay = () => {
    setEditingLog(null);
    setSelectedOutfitId(outfits[0]?.id ?? '');
    setSelectedEventTag('');
    setNotes('');
    setSelfieFile(null);
    setSelfiePreview(null);
  };

  const handleDeleteDayLog = async (logId: string) => {
    if (!confirm('Remove this outfit log from this day?')) return;
    setIsSaving(true);
    try {
      await ApiClient.deleteWearLog(logId);
      await loadLogs();
      await onRefresh();
      closeDayDrawer();
    } catch (err) {
      console.error('Failed to delete wear log:', err);
      alert('Failed to delete outfit log.');
    } finally {
      setIsSaving(false);
    }
  };

  // Open day drawer
  const handleSelectDay = (dayNum: number) => {
    const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    setSelectedDayStr(dStr);

    const dayLogs = logsByDate.get(dStr);
    const existingLog = dayLogs ? dayLogs[0] : null;
    if (existingLog) {
      selectExistingLog(existingLog);
    } else {
      startNewLogForSelectedDay();
    }
  };

  const closeDayDrawer = () => {
    setSelectedDayStr(null);
    setEditingLog(null);
    setSelfieFile(null);
    setSelfiePreview(null);
  };

  const handleSelfieFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelfieFile(file);
      setSelfiePreview(URL.createObjectURL(file));
    }
  };

  const handleSaveDayLog = async () => {
    if (!selectedDayStr) return;
    setIsSaving(true);
    try {
      let photoUrl = editingLog?.photoUrl;
      if (selfieFile) {
        const uploadRes = await ApiClient.uploadPhoto(selfieFile, false);
        photoUrl = uploadRes.imageUrl;
      }

      if (editingLog) {
        // Update existing log
        await ApiClient.updateWearLog(editingLog.id, {
          eventTag: selectedEventTag || undefined,
          notes: notes || undefined,
          photoUrl: photoUrl || undefined
        });
      } else if (selectedOutfitId) {
        // Create new log for this day
        const outfit = outfits.find((o) => o.id === selectedOutfitId);
        if (outfit) {
          const isPastOrToday = selectedDayStr <= todayStr;
          await ApiClient.logWear({
            outfitId: outfit.id,
            itemIds: outfit.itemIds,
            date: selectedDayStr,
            status: isPastOrToday ? 'worn' : 'planned',
            eventTag: selectedEventTag || undefined,
            notes: notes || undefined,
            photoUrl: photoUrl || undefined
          });
        }
      }

      await loadLogs();
      await onRefresh();
      closeDayDrawer();
    } catch (err) {
      console.error('Failed to save calendar entry:', err);
      alert('Failed to save outfit log for this date.');
    } finally {
      setIsSaving(false);
    }
  };

  // Helper to get outfit details
  const getOutfitForLog = (log: WearLog) => {
    return outfits.find((o) => o.id === log.outfitId);
  };

  // Helper for tag color
  const getTagColor = (tag?: string) => {
    if (!tag) return 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300';
    const lower = tag.toLowerCase();
    if (lower.includes('work')) return 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border-blue-200 dark:border-blue-800';
    if (lower.includes('date')) return 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border-rose-200 dark:border-rose-800';
    if (lower.includes('formal')) return 'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 border-purple-200 dark:border-purple-800';
    if (lower.includes('gym')) return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    if (lower.includes('party')) return 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    return 'bg-stone-100 text-stone-800 dark:bg-stone-800 dark:text-stone-300 border-stone-200 dark:border-stone-700';
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      {/* Calendar Header */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl p-6 border border-stone-200 dark:border-stone-800 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">
              Style Calendar & OOTD History
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Track wear history, event contexts, and mirror selfies to avoid repeating recent looks.
            </p>
          </div>
        </div>

        {/* Month Navigation */}
        <div className="flex items-center space-x-2">
          <button
            onClick={goToToday}
            className="px-3 py-1.5 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 text-xs font-semibold rounded-xl transition-colors"
          >
            Today
          </button>
          <button
            onClick={prevMonth}
            className="p-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-xl transition-colors border border-stone-200 dark:border-stone-700"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-serif font-bold text-base sm:text-lg min-w-[150px] text-center text-stone-900 dark:text-stone-100">
            {currentDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </span>
          <button
            onClick={nextMonth}
            className="p-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-xl transition-colors border border-stone-200 dark:border-stone-700"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-4 sm:p-6 shadow-sm overflow-hidden transition-colors">
        {/* Days of week */}
        <div className="grid grid-cols-7 gap-2 text-center pb-3 border-b border-stone-100 dark:border-stone-800 text-xs font-bold text-stone-400 dark:text-stone-500 uppercase tracking-wider">
          <span>Sun</span>
          <span>Mon</span>
          <span>Tue</span>
          <span>Wed</span>
          <span>Thu</span>
          <span>Fri</span>
          <span>Sat</span>
        </div>

        {/* Day Cells */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2 pt-3">
          {/* Empty cells before month start */}
          {Array.from({ length: firstDayOfMonth }).map((_, idx) => (
            <div key={`empty-${idx}`} className="min-h-[90px] sm:min-h-[120px] rounded-2xl bg-stone-50/50 dark:bg-stone-950/20 opacity-40" />
          ))}

          {/* Month days */}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const dayLogs = logsByDate.get(dStr) || [];
            const isToday = dStr === todayStr;
            const primaryLog = dayLogs[0];
            const primaryOutfit = primaryLog ? getOutfitForLog(primaryLog) : null;
            const primaryItem = primaryOutfit?.items?.[0] || items.find((i) => primaryLog?.itemIds?.includes(i.id));

            return (
              <div
                key={`day-${dayNum}`}
                onClick={() => handleSelectDay(dayNum)}
                className={`min-h-[90px] sm:min-h-[120px] rounded-2xl p-2 border transition-all cursor-pointer flex flex-col justify-between group hover:border-amber-400 dark:hover:border-amber-500 hover:shadow-md ${
                  isToday
                    ? 'border-amber-500/80 bg-amber-50/30 dark:bg-amber-950/20 shadow-xs'
                    : 'border-stone-200/80 dark:border-stone-800 bg-white dark:bg-stone-900/60'
                }`}
              >
                {/* Day Header */}
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-mono font-bold px-1.5 py-0.5 rounded-md ${
                    isToday
                      ? 'bg-amber-600 text-white'
                      : 'text-stone-700 dark:text-stone-300 group-hover:text-amber-600'
                  }`}>
                    {dayNum}
                  </span>
                  {primaryLog && (
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center">
                      <CheckCircle2 className="w-3 h-3" />
                    </span>
                  )}
                </div>

                {/* Day Content */}
                {primaryLog ? (
                  <div className="space-y-1 my-1">
                    {/* Selfie or Garment Thumbnail */}
                    <div className="w-full h-10 sm:h-14 rounded-lg bg-stone-100 dark:bg-stone-800 overflow-hidden flex items-center justify-center relative">
                      {primaryLog.photoUrl ? (
                        <img
                          src={primaryLog.photoUrl}
                          alt="OOTD Selfie"
                          className="w-full h-full object-cover"
                        />
                      ) : primaryItem?.thumbnailUrl || primaryItem?.imageUrl ? (
                        <img
                          src={primaryItem.thumbnailUrl || primaryItem.imageUrl || ''}
                          alt={primaryItem.name}
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <Shirt className="w-4 h-4 text-stone-400" />
                      )}
                      {primaryLog.photoUrl && (
                        <div className="absolute bottom-0.5 right-0.5 p-0.5 bg-stone-900/70 rounded text-white text-[8px]">
                          <Camera className="w-2.5 h-2.5" />
                        </div>
                      )}
                    </div>

                    <p className="text-[10px] sm:text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                      {primaryOutfit?.name || 'Logged Outfit'}
                    </p>

                    {/* Event Tag Pill */}
                    {primaryLog.eventTag && (
                      <span className={`inline-block text-[9px] font-bold px-1.5 py-0.2 rounded border truncate max-w-full ${getTagColor(primaryLog.eventTag)}`}>
                        {primaryLog.eventTag}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="text-[10px] text-stone-400 dark:text-stone-500 font-medium">
                      + Log
                    </span>
                  </div>
                )}

                <div className="text-[9px] text-stone-400">
                  {dayLogs.length > 1 ? `+${dayLogs.length - 1} more` : ''}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Day Detail / Edit Modal */}
      {selectedDayStr && (
        <div
          onClick={closeDayDrawer}
          className="fixed inset-0 !mt-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-stone-900 rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7 space-y-5 shadow-2xl border border-stone-200 dark:border-stone-800 transition-colors"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Daily Outfit Log
                </span>
                <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100">
                  {new Date(`${selectedDayStr}T12:00:00`).toLocaleDateString(undefined, {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric'
                  })}
                </h3>
              </div>
              <button
                onClick={closeDayDrawer}
                className="p-1.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Multi-Outfit Selector for Selected Day */}
            {((logsByDate.get(selectedDayStr) || []).length > 0) && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                    Outfits on this day ({(logsByDate.get(selectedDayStr) || []).length})
                  </span>
                  <button
                    type="button"
                    onClick={startNewLogForSelectedDay}
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg flex items-center space-x-1 transition-colors ${
                      editingLog === null
                        ? 'bg-amber-600 text-white'
                        : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Another Outfit</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(logsByDate.get(selectedDayStr) || []).map((log, i) => (
                    <button
                      key={log.id}
                      type="button"
                      onClick={() => selectExistingLog(log)}
                      className={`text-xs px-2.5 py-1.5 rounded-xl border font-medium transition-colors flex items-center space-x-1.5 ${
                        editingLog?.id === log.id
                          ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 border-stone-900 dark:border-stone-100'
                          : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:border-amber-400'
                      }`}
                    >
                      <span>#{i + 1}</span>
                      <span className="truncate max-w-[120px]">{log.eventTag || getOutfitForLog(log)?.name || 'Outfit'}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Outfit Selection */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center space-x-1.5">
                <Layers className="w-3.5 h-3.5 text-stone-400" />
                <span>Outfit</span>
              </label>
              {editingLog ? (
                <div className="p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-700">
                  <div className="font-semibold text-sm text-stone-900 dark:text-stone-100">
                    {getOutfitForLog(editingLog)?.name || 'Custom Outfit'}
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400 capitalize">
                    {getOutfitForLog(editingLog)?.occasion || 'Casual'}
                  </div>
                </div>
              ) : (
                <select
                  value={selectedOutfitId}
                  onChange={(e) => setSelectedOutfitId(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs font-medium text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {outfits.map((outfit) => (
                    <option key={outfit.id} value={outfit.id}>
                      {outfit.name} ({outfit.occasion})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Event / Context Tag (Don't Repeat rule applies here!) */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center justify-between">
                <span className="flex items-center space-x-1.5">
                  <Tag className="w-3.5 h-3.5 text-stone-400" />
                  <span>Event / Context Tag</span>
                </span>
                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-normal">
                  "Don't Repeat" Safeguard Active
                </span>
              </label>
              <div className="flex flex-wrap gap-1.5 pb-1">
                {COMMON_EVENT_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedEventTag(tag)}
                    className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium transition-colors ${
                      selectedEventTag === tag
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-stone-50 dark:bg-stone-800/80 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Or type custom event (e.g. Wedding, Client Lunch)..."
                value={selectedEventTag}
                onChange={(e) => setSelectedEventTag(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {/* OOTD Mirror Selfie Photo */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center space-x-1.5">
                <Camera className="w-3.5 h-3.5 text-stone-400" />
                <span>OOTD Mirror Selfie</span>
              </label>

              {selfiePreview ? (
                <div className="relative w-full h-44 rounded-2xl overflow-hidden bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 flex items-center justify-center">
                  <img
                    src={selfiePreview}
                    alt="OOTD Preview"
                    className="w-full h-full object-cover"
                  />
                  <label className="absolute bottom-2 right-2 px-3 py-1.5 bg-stone-900/80 hover:bg-stone-900 text-white text-xs font-medium rounded-lg cursor-pointer backdrop-blur-xs flex items-center space-x-1 transition-colors">
                    <Upload className="w-3 h-3" />
                    <span>Change Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleSelfieFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              ) : (
                <label className="w-full h-24 border-2 border-dashed border-stone-300 dark:border-stone-700 rounded-2xl flex flex-col items-center justify-center text-stone-500 hover:border-amber-500 hover:bg-amber-50/20 dark:hover:bg-amber-950/10 cursor-pointer transition-all">
                  <Camera className="w-5 h-5 mb-1 text-stone-400" />
                  <span className="text-xs font-medium">Attach Mirror Selfie or OOTD Photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSelfieFileChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                Notes
              </label>
              <textarea
                rows={2}
                placeholder="Comfort, styling notes, compliments received..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {/* Save / Action */}
            <div className="flex items-center justify-between pt-2 border-t border-stone-100 dark:border-stone-800">
              <div>
                {editingLog && (
                  <button
                    type="button"
                    onClick={() => handleDeleteDayLog(editingLog.id)}
                    disabled={isSaving}
                    className="px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl flex items-center space-x-1 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={closeDayDrawer}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveDayLog}
                  disabled={isSaving}
                  className="px-5 py-2 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-950 text-xs font-semibold rounded-xl shadow-xs disabled:opacity-50 transition-all flex items-center space-x-1.5"
                >
                  {isSaving ? (
                    <span>Saving...</span>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      <span>{editingLog ? 'Update Entry' : 'Add Outfit to Day'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
