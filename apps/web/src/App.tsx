import React, { useState, useEffect } from 'react';
import {
  type User,
  type ClothingItem,
  type Outfit,
  type WearLog,
  type WeatherForecast,
  type OutfitRecommendation,
  type CreateClothingItemInput,
  type UpdateClothingItemInput,
  type CreateOutfitInput
} from '@trousseau/shared';
import { ApiClient } from './api/client.js';
import { Navbar } from './components/Navbar.js';
import { TodayPlanner } from './components/TodayPlanner.js';
import { WardrobeCatalog } from './components/WardrobeCatalog.js';
import { OutfitBuilder } from './components/OutfitBuilder.js';
import { LaundryManager } from './components/LaundryManager.js';
import { StyleCalendar } from './components/StyleCalendar.js';
import { PackingPlanner } from './components/PackingPlanner.js';
import { SettingsPage } from './components/SettingsPage.js';
import { SocialFeedbackModal } from './components/SocialFeedbackModal.js';
import { BackupModal } from './components/BackupModal.js';
import { AuthModal } from './components/AuthModal.js';
import { ChangePasswordModal } from './components/ChangePasswordModal.js';
import { AdminPanel } from './components/AdminPanel.js';

export const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  // App data
  const [currentTab, setCurrentTab] = useState<string>('today');
  const [items, setItems] = useState<ClothingItem[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [todayLogs, setTodayLogs] = useState<WearLog[]>([]);
  const [weather, setWeather] = useState<WeatherForecast | null>(null);
  const [recommendations, setRecommendations] = useState<OutfitRecommendation[]>([]);

  // Modals & notifications
  const [activeSocialOutfit, setActiveSocialOutfit] = useState<Outfit | null>(null);
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [wearToast, setWearToast] = useState<string | null>(null);

  // User & preferences
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('trousseau_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    }
    return 'light';
  });

  const [tempUnit, setTempUnit] = useState<import('@trousseau/shared').TemperatureUnit>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('trousseau_temp_unit');
      if (saved === 'C' || saved === 'F') return saved;
    }
    return 'F';
  });

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('trousseau_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('trousseau_temp_unit', tempUnit);
  }, [tempUnit]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const toggleTempUnit = () => {
    setTempUnit((prev) => (prev === 'C' ? 'F' : 'C'));
  };

  // Initial session check
  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    setIsAuthChecking(true);
    try {
      if (ApiClient.getToken()) {
        const res = await ApiClient.getMe();
        setUser(res.user);
        await loadAllData();
      }
    } catch {
      setUser(null);
    } finally {
      setIsAuthChecking(false);
    }
  };

  const loadAllData = async () => {
    try {
      const [itemsRes, outfitsRes, todayRes, weatherRes, recsRes] = await Promise.all([
        ApiClient.getItems(),
        ApiClient.getOutfits(),
        ApiClient.getTodayLog(),
        ApiClient.getWeather().catch(() => ({
          forecast: {
            date: new Date().toISOString().split('T')[0],
            tempCurrentC: 20,
            tempHighC: 23,
            tempLowC: 16,
            precipitationProbability: 0,
            weatherCode: 1,
            description: 'Pleasant & clear',
            isRaining: false
          }
        })),
        ApiClient.getRecommendations()
      ]);

      setItems(itemsRes.items);
      setOutfits(outfitsRes.outfits);
      setTodayLogs(todayRes.logs || (todayRes.log ? [todayRes.log] : []));
      setWeather(weatherRes.forecast);
      setRecommendations(recsRes.recommendations);
    } catch (err) {
      console.error('Error loading data:', err);
    }
  };

  const handleAddItem = async (input: CreateClothingItemInput, file?: File, removeBg?: boolean) => {
    let imageUrl = input.imageUrl;
    let thumbnailUrl = input.thumbnailUrl;
    let hasTransparentBg = false;

    if (file) {
      const uploadRes = await ApiClient.uploadPhoto(file, removeBg);
      imageUrl = uploadRes.imageUrl;
      thumbnailUrl = uploadRes.thumbnailUrl;
      hasTransparentBg = uploadRes.hasTransparentBg;
    }

    await ApiClient.createItem({
      ...input,
      imageUrl,
      thumbnailUrl,
      hasTransparentBg
    });

    await loadAllData();
  };

  const handleUpdateItem = async (
    id: string,
    input: UpdateClothingItemInput,
    file?: File,
    removeBg?: boolean
  ) => {
    const payload: UpdateClothingItemInput = { ...input };

    if (file) {
      const uploadRes = await ApiClient.uploadPhoto(file, removeBg);
      payload.imageUrl = uploadRes.imageUrl;
      payload.thumbnailUrl = uploadRes.thumbnailUrl;
      payload.hasTransparentBg = uploadRes.hasTransparentBg;
    }

    await ApiClient.updateItem(id, payload);
    await loadAllData();
  };

  const handleDeleteItem = async (id: string) => {
    await ApiClient.deleteItem(id);
    await loadAllData();
  };

  const handleWashItem = async (id: string) => {
    await ApiClient.washItem(id);
    await loadAllData();
  };

  const handleWashAllDirty = async () => {
    await ApiClient.washAllDirty();
    await loadAllData();
  };

  const handleCreateOutfit = async (input: CreateOutfitInput) => {
    await ApiClient.createOutfit(input);
    await loadAllData();
  };

  const handleDeleteOutfit = async (id: string) => {
    await ApiClient.deleteOutfit(id);
    await loadAllData();
  };

  const handleConfirmTodayWear = async (
    status: 'worn' | 'skipped',
    replacementOutfitId?: string,
    eventTag?: string,
    photoFile?: File,
    targetLogId?: string
  ) => {
    let photoUrl: string | undefined;
    if (photoFile) {
      try {
        const uploadRes = await ApiClient.uploadPhoto(photoFile, false);
        photoUrl = uploadRes.imageUrl;
      } catch (err) {
        console.error('Failed to upload selfie:', err);
      }
    }

    const logIdToConfirm = targetLogId ?? todayLogs[0]?.id;

    // Determine which outfit is being confirmed so we can build a helpful summary toast
    const existingLog = todayLogs.find((l) => l.id === logIdToConfirm);
    const resolvedOutfitId =
      replacementOutfitId || existingLog?.outfitId || recommendations[0]?.outfit?.id || outfits[0]?.id;
    const resolvedOutfit = outfits.find((o) => o.id === resolvedOutfitId);

    if (logIdToConfirm) {
      await ApiClient.confirmWear(logIdToConfirm, {
        status,
        replacementOutfitId,
        eventTag,
        photoUrl
      });
    } else if (resolvedOutfit) {
      await ApiClient.logWear({
        outfitId: resolvedOutfit.id,
        itemIds: resolvedOutfit.itemIds,
        date: new Date().toISOString().split('T')[0],
        status: 'worn',
        eventTag,
        photoUrl
      });
    }

    await loadAllData();

    if (status === 'worn' && resolvedOutfit) {
      const outfitItems = (resolvedOutfit.items || []).map(
        (it) => items.find((x) => x.id === it.id) || it
      );
      const newlyDirty = outfitItems.filter(
        (it) => it.status === 'clean' && it.wearsSinceWash + 1 >= it.maxWearsBeforeWash
      );
      const tagPart = eventTag ? ` for ${eventTag}` : '';
      const laundryPart =
        newlyDirty.length > 0
          ? ` • ${newlyDirty.map((i) => i.name).join(', ')} moved to Laundry Bin`
          : ' • All items still clean';
      const msg = `Logged "${resolvedOutfit.name}"${tagPart}! Updated ${outfitItems.length} item${outfitItems.length === 1 ? '' : 's'}${laundryPart}.`;
      setWearToast(msg);
      setTimeout(() => setWearToast(null), 5500);
    }
  };

  const handleSeedSampleWardrobe = async () => {
    const res = await ApiClient.seedSampleWardrobe();
    await loadAllData();
    if (res.createdItems > 0) {
      setWearToast(`Loaded ${res.createdItems} sample items and ${res.createdOutfits} outfits! Explore freely and clear them anytime.`);
      setTimeout(() => setWearToast(null), 5500);
    }
  };

  const handleClearSampleWardrobe = async () => {
    const res = await ApiClient.clearSampleWardrobe();
    await loadAllData();
    setWearToast(`Cleared ${res.deletedItems} sample items and ${res.deletedOutfits} sample outfits.`);
    setTimeout(() => setWearToast(null), 4500);
  };

  const handlePlanOutfit = async (outfitId: string, eventTag?: string, status: 'planned' | 'worn' = 'planned') => {
    const outfit = outfits.find(o => o.id === outfitId);
    if (!outfit) return;

    await ApiClient.logWear({
      outfitId,
      itemIds: outfit.itemIds,
      date: new Date().toISOString().split('T')[0],
      status,
      eventTag
    });
    await loadAllData();
  };

  const handleRemoveTodayOutfit = async (logId: string) => {
    await ApiClient.deleteWearLog(logId);
    await loadAllData();
  };

  const handleLogout = () => {
    ApiClient.clearToken();
    setUser(null);
  };

  if (isAuthChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 dark:bg-stone-950 transition-colors">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-stone-900 dark:border-stone-100" />
      </div>
    );
  }

  if (!user) {
    return (
      <AuthModal
        onSuccess={(loggedUser) => {
          setUser(loggedUser);
          loadAllData();
        }}
      />
    );
  }

  const dirtyCount = items.filter(
    (i) => i.status === 'needs_wash' || i.wearsSinceWash >= i.maxWearsBeforeWash
  ).length;

  const hasSampleItems = items.some((i) => i.tags?.includes('sample_demo'));

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 flex flex-col transition-colors duration-200">
      <Navbar
        currentTab={currentTab}
        onTabChange={setCurrentTab}
        user={user}
        weather={weather}
        laundryCount={dirtyCount}
        tempUnit={tempUnit}
        onLogout={handleLogout}
      />

      {wearToast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 px-4 py-3 rounded-2xl shadow-2xl border border-stone-700 dark:border-stone-300 text-xs sm:text-sm font-medium flex items-start space-x-3">
          <span className="text-emerald-400 dark:text-emerald-600 font-bold">✓</span>
          <span className="flex-1 leading-relaxed">{wearToast}</span>
          <button
            type="button"
            onClick={() => setWearToast(null)}
            className="text-stone-400 hover:text-white dark:hover:text-stone-900 font-bold ml-1"
          >
            ✕
          </button>
        </div>
      )}

      <main className="flex-1 pb-16">
        {currentTab === 'today' && (
          <TodayPlanner
            weather={weather}
            todayLogs={todayLogs}
            recommendations={recommendations}
            allOutfits={outfits}
            allItems={items}
            hasSampleItems={hasSampleItems}
            tempUnit={tempUnit}
            onConfirmTodayWear={handleConfirmTodayWear}
            onPlanOutfit={handlePlanOutfit}
            onRemoveTodayOutfit={handleRemoveTodayOutfit}
            onSeedSampleWardrobe={handleSeedSampleWardrobe}
            onClearSampleWardrobe={handleClearSampleWardrobe}
            onGoToOutfitBuilder={() => setCurrentTab('outfits')}
            onGoToWardrobe={() => setCurrentTab('wardrobe')}
            onGoToLaundry={() => setCurrentTab('laundry')}
          />
        )}

        {currentTab === 'calendar' && (
          <StyleCalendar
            outfits={outfits}
            items={items}
            tempUnit={tempUnit}
            onRefresh={loadAllData}
          />
        )}

        {currentTab === 'packing' && (
          <PackingPlanner
            items={items}
            onWashItem={handleWashItem}
            onRefresh={loadAllData}
          />
        )}

        {currentTab === 'wardrobe' && (
          <WardrobeCatalog
            items={items}
            tempUnit={tempUnit}
            onAddItem={handleAddItem}
            onUpdateItem={handleUpdateItem}
            onDeleteItem={handleDeleteItem}
            onWashItem={handleWashItem}
            onRefresh={loadAllData}
          />
        )}

        {currentTab === 'outfits' && (
          <OutfitBuilder
            outfits={outfits}
            items={items}
            onCreateOutfit={handleCreateOutfit}
            onDeleteOutfit={handleDeleteOutfit}
            onOpenSocial={(outfit) => setActiveSocialOutfit(outfit)}
          />
        )}

        {currentTab === 'laundry' && (
          <LaundryManager
            items={items}
            onWashItem={handleWashItem}
            onWashAll={handleWashAllDirty}
          />
        )}

        {currentTab === 'admin' && user.isAdmin && (
          <AdminPanel currentUser={user} />
        )}

        {currentTab === 'settings' && (
          <SettingsPage
            user={user}
            theme={theme}
            onToggleTheme={toggleTheme}
            tempUnit={tempUnit}
            onToggleTempUnit={toggleTempUnit}
            onOpenBackup={() => setIsBackupOpen(true)}
            onOpenChangePassword={() => setIsChangePasswordOpen(true)}
            onGoToAdmin={user.isAdmin ? () => setCurrentTab('admin') : undefined}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* Social Feedback / Rating Modal */}
      {activeSocialOutfit && (
        <SocialFeedbackModal
          outfit={activeSocialOutfit}
          onClose={() => {
            setActiveSocialOutfit(null);
            loadAllData();
          }}
        />
      )}

      {/* Backup & Restore Modal */}
      <BackupModal
        isOpen={isBackupOpen}
        onClose={() => setIsBackupOpen(false)}
        onRestored={loadAllData}
      />

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
      />
    </div>
  );
};

export default App;
