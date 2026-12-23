import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
  Alert,
  Modal,
  SafeAreaView,
  StatusBar,
  RefreshControl,
  Switch
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import {
  formatTemp,
  formatCategoryLabel,
  ClothingCategories,
  DEFAULT_MAX_WEARS,
  Occasions,
  type ClothingCategory,
  type Occasion,
  type TemperatureUnit
} from '@trousseau/shared';

interface WeatherData {
  tempCurrentC: number;
  tempHighC: number;
  tempLowC: number;
  description: string;
  isRaining: boolean;
}

interface ClothingItem {
  id: string;
  name: string;
  category: string;
  brand?: string | null;
  size?: string | null;
  season?: string;
  tags?: string[];
  thumbnailUrl?: string | null;
  imageUrl?: string | null;
  wearsSinceWash: number;
  maxWearsBeforeWash: number;
  totalLifetimeWears?: number;
  totalWashes?: number;
  rainFriendly?: boolean;
  price?: number | null;
  costPerWear?: number | null;
  status: string;
}

interface Outfit {
  id: string;
  name: string;
  occasion: string;
  season?: string;
  wearCount?: number;
  items?: ClothingItem[];
  itemIds: string[];
}

interface WearLogItem {
  id: string;
  outfitId?: string | null;
  outfitName?: string | null;
  itemIds: string[];
  date: string;
  status: 'planned' | 'worn' | 'skipped';
  eventTag?: string | null;
  notes?: string | null;
  photoUrl?: string | null;
}

interface DailySlot {
  key: string;
  log: WearLogItem | null;
  outfit: Outfit | null;
}

interface UpcomingDayPlanItem {
  date: string;
  dayOffset: number;
  plannedLogs: WearLogItem[];
  recommendedOutfit: Outfit | null;
  recommendationReason?: string;
}

interface OfflineSnapshot {
  syncedAt: string;
  forecastDays: number;
  weather: WeatherData | null;
  todayLogs: WearLogItem[];
  recommendedOutfit: Outfit | null;
  upcomingPlan: UpcomingDayPlanItem[];
  allOutfits: Outfit[];
  allItems: ClothingItem[];
}

type MobileAuthMode = 'login' | 'register' | 'reset';
type MobileTab = 'today' | 'wardrobe' | 'outfits' | 'laundry' | 'settings';

const WARDROBE_CATEGORIES: string[] = ['all', ...ClothingCategories];
const EVENT_TAG_PRESETS = ['Work', 'Date Night', 'Casual', 'Formal', 'Gym', 'Party', 'Travel'];
const FORECAST_DAY_PRESETS = [3, 5, 7, 10, 14, 21, 30];

// Resilient offline cache: prefers expo-file-system (no size limit), falls back to chunked SecureStore
function getExpoFileSystem(): any {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('expo-file-system');
  } catch {
    return null;
  }
}

const OFFLINE_CACHE_FILENAME = 'trousseau_offline_cache.json';
const SECURE_STORE_CHUNK_SIZE = 1800;

async function saveOfflineSnapshot(snapshot: OfflineSnapshot): Promise<void> {
  const serialized = JSON.stringify(snapshot);
  const fs = getExpoFileSystem();
  if (fs?.documentDirectory && fs?.writeAsStringAsync) {
    try {
      await fs.writeAsStringAsync(`${fs.documentDirectory}${OFFLINE_CACHE_FILENAME}`, serialized);
      return;
    } catch {
      // fall through to SecureStore fallback
    }
  }

  try {
    const chunks: string[] = [];
    for (let i = 0; i < serialized.length; i += SECURE_STORE_CHUNK_SIZE) {
      chunks.push(serialized.slice(i, i + SECURE_STORE_CHUNK_SIZE));
    }
    await SecureStore.setItemAsync('trousseau_cache_chunks', String(chunks.length));
    for (let i = 0; i < chunks.length; i++) {
      await SecureStore.setItemAsync(`trousseau_cache_${i}`, chunks[i]);
    }
  } catch {
    // ignore storage errors gracefully
  }
}

async function loadOfflineSnapshot(): Promise<OfflineSnapshot | null> {
  const fs = getExpoFileSystem();
  if (fs?.documentDirectory && fs?.readAsStringAsync) {
    try {
      const path = `${fs.documentDirectory}${OFFLINE_CACHE_FILENAME}`;
      const info = fs.getInfoAsync ? await fs.getInfoAsync(path) : { exists: true };
      if (info?.exists) {
        const raw = await fs.readAsStringAsync(path);
        if (raw) return JSON.parse(raw) as OfflineSnapshot;
      }
    } catch {
      // fall through to SecureStore fallback
    }
  }

  try {
    const countStr = await SecureStore.getItemAsync('trousseau_cache_chunks');
    const count = countStr ? parseInt(countStr, 10) : 0;
    if (!count || Number.isNaN(count)) return null;
    let combined = '';
    for (let i = 0; i < count; i++) {
      const part = await SecureStore.getItemAsync(`trousseau_cache_${i}`);
      if (part === null) return null;
      combined += part;
    }
    return JSON.parse(combined) as OfflineSnapshot;
  } catch {
    return null;
  }
}

async function clearOfflineSnapshot(): Promise<void> {
  const fs = getExpoFileSystem();
  if (fs?.documentDirectory && fs?.deleteAsync) {
    try {
      await fs.deleteAsync(`${fs.documentDirectory}${OFFLINE_CACHE_FILENAME}`, { idempotent: true });
    } catch {
      // ignore
    }
  }
  try {
    const countStr = await SecureStore.getItemAsync('trousseau_cache_chunks');
    const count = countStr ? parseInt(countStr, 10) : 0;
    for (let i = 0; i < count; i++) {
      await SecureStore.deleteItemAsync(`trousseau_cache_${i}`);
    }
    await SecureStore.deleteItemAsync('trousseau_cache_chunks');
  } catch {
    // ignore
  }
}

function normalizeServerUrl(raw: string): { url: string; warning?: string; error?: string } {
  let trimmed = raw.trim();
  if (!trimmed) {
    return { url: '', error: 'Please enter your Trousseau server URL (e.g. http://192.168.1.50:4000).' };
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `http://${trimmed}`;
  }

  // Strip trailing slashes and accidental /api suffix
  trimmed = trimmed.replace(/\/+$/, '').replace(/\/api$/i, '');

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return {
        url: trimmed,
        warning:
          'localhost / 127.0.0.1 points to your phone itself, not your server. Use your server LAN IP (e.g. http://192.168.1.50:4000) or domain name.'
      };
    }
    return { url: trimmed };
  } catch {
    return {
      url: trimmed,
      error: `Invalid server URL "${raw.trim()}". Use format http://192.168.1.50:4000 or https://yourdomain.com.`
    };
  }
}

export default function App() {
  const [serverUrl, setServerUrl] = useState('');
  const [token, setToken] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Navigation & preferences
  const [activeTab, setActiveTab] = useState<MobileTab>('today');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [tempUnit, setTempUnit] = useState<TemperatureUnit>('F');
  const [pullToRefreshEnabled, setPullToRefreshEnabled] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lightboxImage, setLightboxImage] = useState<{ uri: string; title: string } | null>(null);

  // Auth inputs & mode
  const [authMode, setAuthMode] = useState<MobileAuthMode>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Forgot / Reset password inputs
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetCodeRequested, setResetCodeRequested] = useState(false);

  // Change password modal (logged in)
  const [isChangePwVisible, setIsChangePwVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changePwError, setChangePwError] = useState<string | null>(null);
  const [changePwLoading, setChangePwLoading] = useState(false);

  // Core Data State
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [todayLogs, setTodayLogs] = useState<WearLogItem[]>([]);
  const [recommendedOutfit, setRecommendedOutfit] = useState<Outfit | null>(null);
  const [upcomingPlan, setUpcomingPlan] = useState<UpcomingDayPlanItem[]>([]);
  const [allOutfits, setAllOutfits] = useState<Outfit[]>([]);
  const [allItems, setAllItems] = useState<ClothingItem[]>([]);

  // Offline / Travel Mode state
  const [forecastDays, setForecastDays] = useState<number>(7);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [isDaysModalVisible, setIsDaysModalVisible] = useState<boolean>(false);
  const [customDaysInput, setCustomDaysInput] = useState<string>('7');

  // Wardrobe filters & detail modal
  const [wardrobeCategory, setWardrobeCategory] = useState<string>('all');
  const [wardrobeSearch, setWardrobeSearch] = useState<string>('');
  const [selectedItem, setSelectedItem] = useState<ClothingItem | null>(null);

  // Add / Edit Item modal state (mobile camera & quick add)
  const [isItemFormVisible, setIsItemFormVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<ClothingItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<ClothingCategory>('tops');
  const [itemBrand, setItemBrand] = useState('');
  const [itemSize, setItemSize] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemMaxWears, setItemMaxWears] = useState<string>(String(DEFAULT_MAX_WEARS['tops']));
  const [itemRainFriendly, setItemRainFriendly] = useState(false);
  const [itemPhotoUri, setItemPhotoUri] = useState<string | null>(null);
  const [showItemAdvanced, setShowItemAdvanced] = useState(false);
  const [isItemSaving, setIsItemSaving] = useState(false);

  // Create Outfit modal state
  const [isCreateOutfitVisible, setIsCreateOutfitVisible] = useState(false);
  const [newOutfitName, setNewOutfitName] = useState('');
  const [newOutfitOccasion, setNewOutfitOccasion] = useState<Occasion>('casual');
  const [selectedOutfitItemIds, setSelectedOutfitItemIds] = useState<string[]>([]);
  const [isOutfitSaving, setIsOutfitSaving] = useState(false);

  // Today modals: Swap, Confirm with Event Tag, Add Additional Outfit
  const [swapTargetLogId, setSwapTargetLogId] = useState<string | null | undefined>(undefined);
  const [confirmTargetSlot, setConfirmTargetSlot] = useState<DailySlot | null>(null);
  const [confirmEventTag, setConfirmEventTag] = useState<string>('Casual');
  const [isAddOutfitModalVisible, setIsAddOutfitModalVisible] = useState(false);
  const [addEventTag, setAddEventTag] = useState<string>('Date Night');
  const [addMarkWorn, setAddMarkWorn] = useState<boolean>(false);

  // Auto-restore session AND offline cache from device storage on launch (never forces re-login when offline)
  useEffect(() => {
    (async () => {
      try {
        const [savedUrl, savedToken, savedDaysStr, savedTempUnit, savedTheme, savedPullRefresh, cached] = await Promise.all([
          SecureStore.getItemAsync('trousseau_server_url'),
          SecureStore.getItemAsync('trousseau_token'),
          SecureStore.getItemAsync('trousseau_forecast_days'),
          SecureStore.getItemAsync('trousseau_temp_unit'),
          SecureStore.getItemAsync('trousseau_theme'),
          SecureStore.getItemAsync('trousseau_pull_to_refresh'),
          loadOfflineSnapshot()
        ]);

        const restoredDays = savedDaysStr ? Math.min(30, Math.max(1, parseInt(savedDaysStr, 10) || 7)) : 7;
        setForecastDays(restoredDays);
        setCustomDaysInput(String(restoredDays));

        if (savedTempUnit === 'C' || savedTempUnit === 'F') setTempUnit(savedTempUnit);
        if (savedTheme === 'light' || savedTheme === 'dark') setTheme(savedTheme);
        if (savedPullRefresh === 'false') setPullToRefreshEnabled(false);

        if (savedUrl) setServerUrl(savedUrl);

        if (cached) {
          setWeather(cached.weather);
          setTodayLogs(cached.todayLogs || []);
          setRecommendedOutfit(cached.recommendedOutfit || null);
          setUpcomingPlan(cached.upcomingPlan || []);
          setAllOutfits(cached.allOutfits || []);
          setAllItems(cached.allItems || []);
          setLastSyncedAt(cached.syncedAt || null);
        }

        if (savedToken && savedUrl) {
          setToken(savedToken);
          setIsConnected(true);
          // Sync silently in the background; if traveling without internet, stay in app with cached outfits
          await loadDashboardData(savedToken, savedUrl, restoredDays, true);
        } else if (cached) {
          // Even if token wasn't found but cache exists, let user view their cached outfits offline
          setIsConnected(true);
          setIsOffline(true);
        }
      } catch {
        // Fallback gracefully to login screen
      }
    })();
  }, []);

  const apiRequest = async (path: string, options: any = {}, overrideToken?: string, overrideUrl?: string) => {
    const normalized = normalizeServerUrl(overrideUrl || serverUrl);
    if (normalized.error) {
      throw new Error(normalized.error);
    }

    const fullUrl = `${normalized.url}${path}`;
    const activeToken = overrideToken || token;
    const headers = {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
      ...(options.headers || {})
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    let res: Response;
    try {
      res = await fetch(fullUrl, {
        ...options,
        headers,
        signal: controller.signal
      });
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new Error(
          `Request timed out after 12s connecting to ${fullUrl}. Check that your Trousseau server is running and reachable from this device.`
        );
      }

      const rawMsg = err?.message || 'Network request failed';
      const hints: string[] = [];
      if (normalized.warning) {
        hints.push(normalized.warning);
      } else {
        hints.push('Verify the server IP/hostname and port (default 4000).');
        hints.push('Ensure your phone is on the same Wi-Fi/VPN as the server and port 4000 is open in your firewall.');
        if (normalized.url.startsWith('https://')) {
          hints.push('If using HTTPS, make sure the SSL certificate is valid and trusted by your device.');
        }
      }
      throw new Error(`Could not reach ${fullUrl} (${rawMsg}). ${hints.join(' ')}`);
    } finally {
      clearTimeout(timeoutId);
    }

    const rawText = await res.text();
    let parsedBody: any = null;
    if (rawText) {
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        parsedBody = null;
      }
    }

    if (!res.ok) {
      const serverMsg =
        parsedBody?.error ||
        parsedBody?.message ||
        (rawText && !rawText.trim().startsWith('<') ? rawText.slice(0, 160) : res.statusText) ||
        'Request failed';

      if (res.status === 404) {
        throw new Error(`HTTP 404 from ${fullUrl}: ${serverMsg}. Verify this URL points to your Trousseau server.`);
      }
      throw new Error(`HTTP ${res.status}: ${serverMsg}`);
    }

    if (rawText && parsedBody === null) {
      throw new Error(
        `Server at ${fullUrl} returned a non-JSON response (HTTP ${res.status}). Check that you entered the Trousseau server URL and not a proxy error page.`
      );
    }

    return parsedBody ?? {};
  };

  const handleTestConnection = async () => {
    setAuthError(null);
    setAuthNotice(null);
    const normalized = normalizeServerUrl(serverUrl);
    if (normalized.error) {
      setAuthError(normalized.error);
      return;
    }
    setServerUrl(normalized.url);
    setIsLoading(true);
    try {
      const health = await apiRequest('/api/health', {}, '', normalized.url);
      setAuthNotice(`Connected to ${health.app || 'Trousseau'} v${health.version || '0.1.0'} at ${normalized.url}`);
    } catch (err: any) {
      setAuthError(err.message || 'Unable to reach server.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async () => {
    setAuthError(null);
    setAuthNotice(null);
    const normalized = normalizeServerUrl(serverUrl);
    if (normalized.error) {
      setAuthError(normalized.error);
      return;
    }
    if (!username.trim() || !password) {
      setAuthError('Please enter your username/email and password.');
      return;
    }

    setServerUrl(normalized.url);
    setIsLoading(true);
    try {
      const data = await apiRequest(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({
            usernameOrEmail: username.trim(),
            password
          })
        },
        '',
        normalized.url
      );

      setToken(data.token);
      setIsConnected(true);
      await SecureStore.setItemAsync('trousseau_server_url', normalized.url);
      await SecureStore.setItemAsync('trousseau_token', data.token);
      await loadDashboardData(data.token, normalized.url);
    } catch (err: any) {
      const msg = err.message || 'Unable to connect to your Trousseau server.';
      setAuthError(msg);
      Alert.alert('Sign In Failed', msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async () => {
    setAuthError(null);
    setAuthNotice(null);
    const normalized = normalizeServerUrl(serverUrl);
    if (normalized.error) {
      setAuthError(normalized.error);
      return;
    }
    if (!username.trim() || password.length < 8) {
      setAuthError('Please enter a username (min 3 chars) and password (min 8 chars).');
      return;
    }

    setServerUrl(normalized.url);
    setIsLoading(true);
    try {
      const trimmedEmail = email.trim();
      const data = await apiRequest(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({
            username: username.trim(),
            displayName: (displayName || username).trim(),
            ...(trimmedEmail ? { email: trimmedEmail } : {}),
            password
          })
        },
        '',
        normalized.url
      );

      setToken(data.token);
      setIsConnected(true);
      await SecureStore.setItemAsync('trousseau_server_url', normalized.url);
      await SecureStore.setItemAsync('trousseau_token', data.token);
      await loadDashboardData(data.token, normalized.url);
    } catch (err: any) {
      const msg = err.message || 'Unable to create account.';
      setAuthError(msg);
      Alert.alert('Registration Failed', msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestResetCode = async () => {
    setAuthError(null);
    setAuthNotice(null);
    const normalized = normalizeServerUrl(serverUrl);
    if (normalized.error) {
      setAuthError(normalized.error);
      return;
    }
    if (!username.trim()) {
      setAuthError('Please enter your username or email.');
      return;
    }

    setServerUrl(normalized.url);
    setIsLoading(true);
    try {
      const res = await apiRequest(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ usernameOrEmail: username.trim() })
        },
        '',
        normalized.url
      );
      setResetCodeRequested(true);
      setAuthNotice(res.message);
    } catch (err: any) {
      setAuthError(err.message || 'Failed to request reset code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmResetPassword = async () => {
    setAuthError(null);
    setAuthNotice(null);
    const normalized = normalizeServerUrl(serverUrl);
    if (normalized.error) {
      setAuthError(normalized.error);
      return;
    }
    if (!username.trim() || !resetCode.trim()) {
      setAuthError('Please enter your username/email and reset code.');
      return;
    }
    if (resetNewPassword.length < 8) {
      setAuthError('New password must be at least 8 characters.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setAuthError('New passwords do not match.');
      return;
    }

    setServerUrl(normalized.url);
    setIsLoading(true);
    try {
      const res = await apiRequest(
        '/api/auth/reset-password',
        {
          method: 'POST',
          body: JSON.stringify({
            usernameOrEmail: username.trim(),
            resetCode: resetCode.trim(),
            newPassword: resetNewPassword
          })
        },
        '',
        normalized.url
      );
      setResetCode('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setResetCodeRequested(false);
      setPassword('');
      setAuthMode('login');
      setAuthNotice(res.message || 'Password reset successfully. You can now sign in.');
    } catch (err: any) {
      setAuthError(err.message || 'Failed to reset password.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangePassword = async () => {
    setChangePwError(null);
    if (!currentPassword) {
      setChangePwError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setChangePwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setChangePwError('New passwords do not match.');
      return;
    }

    setChangePwLoading(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setIsChangePwVisible(false);
      Alert.alert('Password Updated', 'Your password has been changed successfully.');
    } catch (err: any) {
      setChangePwError(err.message || 'Failed to update password.');
    } finally {
      setChangePwLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await SecureStore.deleteItemAsync('trousseau_token');
      await clearOfflineSnapshot();
    } catch {
      // ignore
    }
    setToken('');
    setIsConnected(false);
    setIsOffline(false);
  };

  const loadDashboardData = async (
    authToken?: string,
    serverUrlOverride?: string,
    daysOverride?: number,
    silentOnOffline = false
  ) => {
    setIsLoading(true);
    try {
      const activeToken = authToken || token;
      const activeUrl = serverUrlOverride || serverUrl;
      const daysToFetch = daysOverride ?? forecastDays;

      const [weatherRes, todayRes, recsRes, upcomingRes, outfitsRes, itemsRes] = await Promise.all([
        apiRequest('/api/weather/current', {}, activeToken, activeUrl).catch(() => ({
          forecast: {
            tempCurrentC: 21,
            tempHighC: 24,
            tempLowC: 17,
            description: 'Mild & pleasant',
            isRaining: false
          }
        })),
        apiRequest('/api/wear-logs/today', {}, activeToken, activeUrl),
        apiRequest('/api/recommendations', {}, activeToken, activeUrl),
        apiRequest(`/api/recommendations/upcoming?days=${daysToFetch}`, {}, activeToken, activeUrl).catch(() => ({
          plan: []
        })),
        apiRequest('/api/outfits', {}, activeToken, activeUrl),
        apiRequest('/api/items', {}, activeToken, activeUrl)
      ]);

      const fetchedWeather: WeatherData = weatherRes.forecast;
      const logsForToday: WearLogItem[] = todayRes.logs || (todayRes.log ? [todayRes.log] : []);
      const fetchedOutfits: Outfit[] = outfitsRes.outfits || [];
      const fetchedItems: ClothingItem[] = itemsRes.items || [];
      const fetchedRecOutfit: Outfit | null =
        recsRes.recommendations?.[0]?.outfit || fetchedOutfits[0] || null;
      const fetchedUpcoming: UpcomingDayPlanItem[] = upcomingRes.plan || [];
      const syncedAt = new Date().toISOString();

      setWeather(fetchedWeather);
      setTodayLogs(logsForToday);
      setAllOutfits(fetchedOutfits);
      setAllItems(fetchedItems);
      setRecommendedOutfit(fetchedRecOutfit);
      setUpcomingPlan(fetchedUpcoming);
      setLastSyncedAt(syncedAt);
      setIsOffline(false);

      // Persist full snapshot to device for offline travel access
      await saveOfflineSnapshot({
        syncedAt,
        forecastDays: daysToFetch,
        weather: fetchedWeather,
        todayLogs: logsForToday,
        recommendedOutfit: fetchedRecOutfit,
        upcomingPlan: fetchedUpcoming,
        allOutfits: fetchedOutfits,
        allItems: fetchedItems
      });
    } catch (err: any) {
      // Never kick user back to login when offline; show cached data calmly
      setIsOffline(true);
      if (!silentOnOffline && !lastSyncedAt && allOutfits.length === 0) {
        Alert.alert('Offline Mode', err.message || 'Could not reach server. Showing cached data if available.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveForecastDays = async (days: number) => {
    const clamped = Math.min(30, Math.max(1, Math.floor(days) || 7));
    setForecastDays(clamped);
    setCustomDaysInput(String(clamped));
    setIsDaysModalVisible(false);
    try {
      await SecureStore.setItemAsync('trousseau_forecast_days', String(clamped));
    } catch {
      // ignore
    }
    await loadDashboardData(undefined, undefined, clamped, true);
  };

  const handleSetTempUnit = async (unit: TemperatureUnit) => {
    setTempUnit(unit);
    try {
      await SecureStore.setItemAsync('trousseau_temp_unit', unit);
    } catch {
      // ignore
    }
  };

  const handleSetTheme = async (nextTheme: 'light' | 'dark') => {
    setTheme(nextTheme);
    try {
      await SecureStore.setItemAsync('trousseau_theme', nextTheme);
    } catch {
      // ignore
    }
  };

  const handleTogglePullToRefresh = async (enabled: boolean) => {
    setPullToRefreshEnabled(enabled);
    try {
      await SecureStore.setItemAsync('trousseau_pull_to_refresh', String(enabled));
    } catch {
      // ignore
    }
  };

  const handlePullRefresh = async () => {
    setIsRefreshing(true);
    try {
      await loadDashboardData(undefined, undefined, forecastDays, true);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Smart date rollover: if offline on a later day than last sync, look up today's date in cached upcomingPlan
  const todayDateStr = new Date().toISOString().split('T')[0];
  const cachedTodayFromPlan = upcomingPlan.find((d) => d.date === todayDateStr);
  const logsMatchingToday = todayLogs.filter((l) => l.date === todayDateStr);
  const effectiveTodayLogs =
    logsMatchingToday.length > 0
      ? logsMatchingToday
      : cachedTodayFromPlan?.plannedLogs?.length
      ? cachedTodayFromPlan.plannedLogs
      : [];

  const defaultOutfit =
    cachedTodayFromPlan?.recommendedOutfit || recommendedOutfit || allOutfits[0] || null;
  const dailySlots: DailySlot[] =
    effectiveTodayLogs.length > 0
      ? effectiveTodayLogs.map((log) => ({
          key: log.id,
          log,
          outfit: allOutfits.find((o) => o.id === log.outfitId) || defaultOutfit
        }))
      : defaultOutfit
      ? [{ key: 'default-slot', log: null, outfit: defaultOutfit }]
      : [];

  // Remaining future days from today onward (excludes today since today is shown above)
  const futureDaysPlan = upcomingPlan.filter((d) => d.date > todayDateStr);

  // Confirm wear for a specific daily slot
  const handleConfirmSlotWorn = async (slot: DailySlot, eventTag?: string) => {
    if (!slot.outfit) return;
    setIsLoading(true);
    try {
      if (!slot.log) {
        await apiRequest('/api/wear-logs', {
          method: 'POST',
          body: JSON.stringify({
            outfitId: slot.outfit.id,
            itemIds: slot.outfit.itemIds,
            date: new Date().toISOString().split('T')[0],
            status: 'worn',
            eventTag: eventTag?.trim() || undefined
          })
        });
      } else {
        await apiRequest(`/api/wear-logs/${slot.log.id}/confirm`, {
          method: 'POST',
          body: JSON.stringify({
            status: 'worn',
            eventTag: eventTag?.trim() || slot.log.eventTag || undefined
          })
        });
      }

      setConfirmTargetSlot(null);

      // Build rich cause-and-effect feedback summary
      const outfitItems = (slot.outfit.items || []).map(
        (it) => allItems.find((x) => x.id === it.id) || it
      );
      const newlyDirty = outfitItems.filter(
        (it) => it.status === 'clean' && it.wearsSinceWash + 1 >= it.maxWearsBeforeWash
      );
      const tagPart = eventTag ? ` for ${eventTag}` : '';
      const laundryPart =
        newlyDirty.length > 0
          ? `\n\n🧺 Moved to Laundry Bin: ${newlyDirty.map((i) => i.name).join(', ')}.`
          : '\n\nAll items are still clean and ready for another wear.';

      Alert.alert(
        'Wear Confirmed!',
        `Logged "${slot.outfit.name}"${tagPart} (${outfitItems.length} item${outfitItems.length === 1 ? '' : 's'} updated).${laundryPart}`
      );
      await loadDashboardData();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to confirm wear');
    } finally {
      setIsLoading(false);
    }
  };

  // Sample Wardrobe seed & clear
  const handleSeedSampleWardrobe = async () => {
    setIsLoading(true);
    try {
      const res = await apiRequest('/api/items/sample', { method: 'POST' });
      await loadDashboardData();
      Alert.alert(
        'Sample Wardrobe Loaded!',
        `Added ${res.createdItems} sample items and ${res.createdOutfits} outfits so you can explore right away. Clear them anytime from the top banner.`
      );
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not load sample wardrobe');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearSampleWardrobe = async () => {
    setIsLoading(true);
    try {
      const res = await apiRequest('/api/items/sample', { method: 'DELETE' });
      await loadDashboardData();
      Alert.alert('Sample Data Cleared', `Removed ${res.deletedItems} sample items and ${res.deletedOutfits} sample outfits.`);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not clear sample wardrobe');
    } finally {
      setIsLoading(false);
    }
  };

  // Mobile Photo Upload + Add / Edit Clothing Item
  const openMobileAddItem = () => {
    setEditingItem(null);
    setItemName('');
    setItemCategory('tops');
    setItemBrand('');
    setItemSize('');
    setItemPrice('');
    setItemMaxWears(String(DEFAULT_MAX_WEARS['tops']));
    setItemRainFriendly(false);
    setItemPhotoUri(null);
    setShowItemAdvanced(false);
    setIsItemFormVisible(true);
  };

  const openMobileEditItem = (item: ClothingItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemCategory((item.category as ClothingCategory) || 'tops');
    setItemBrand(item.brand || '');
    setItemSize(item.size || '');
    setItemPrice(item.price != null ? String(item.price) : '');
    setItemMaxWears(String(item.maxWearsBeforeWash));
    setItemRainFriendly(Boolean(item.rainFriendly));
    setItemPhotoUri(null);
    setShowItemAdvanced(true);
    setSelectedItem(null);
    setIsItemFormVisible(true);
  };

  const handlePickItemPhoto = async (source: 'camera' | 'gallery') => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Camera Permission', 'Please allow camera access to photograph your clothes.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.8
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          setItemPhotoUri(res.assets[0].uri);
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Photo Library Permission', 'Please allow photo library access to pick a garment photo.');
          return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.8
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          setItemPhotoUri(res.assets[0].uri);
        }
      }
    } catch (err: any) {
      Alert.alert('Photo Error', err?.message || 'Unable to select photo.');
    }
  };

  const uploadLocalPhoto = async (localUri: string): Promise<{ imageUrl: string; thumbnailUrl: string; hasTransparentBg: boolean }> => {
    const normalized = normalizeServerUrl(serverUrl);
    if (normalized.error) throw new Error(normalized.error);

    const filename = localUri.split('/').pop() || 'garment.jpg';
    const ext = filename.split('.').pop()?.toLowerCase() || 'jpg';
    const mimeType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

    const formData = new FormData();
    formData.append('file', {
      uri: localUri,
      name: filename,
      type: mimeType
    } as any);
    formData.append('removeBackground', 'false');

    const res = await fetch(`${normalized.url}/api/items/upload`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: formData
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Photo upload failed (HTTP ${res.status}): ${errText.slice(0, 120)}`);
    }
    return await res.json();
  };

  const handleSaveMobileItem = async () => {
    if (!itemName.trim()) {
      Alert.alert('Name Required', 'Please enter a name for this clothing item.');
      return;
    }

    setIsItemSaving(true);
    try {
      let uploaded: { imageUrl: string; thumbnailUrl: string; hasTransparentBg: boolean } | null = null;
      if (itemPhotoUri) {
        uploaded = await uploadLocalPhoto(itemPhotoUri);
      }

      const parsedPrice = itemPrice.trim() ? parseFloat(itemPrice) : undefined;
      const parsedMaxWears = parseInt(itemMaxWears, 10) || DEFAULT_MAX_WEARS[itemCategory] || 2;

      const payload: any = {
        name: itemName.trim(),
        category: itemCategory,
        brand: itemBrand.trim() || undefined,
        size: itemSize.trim() || undefined,
        maxWearsBeforeWash: parsedMaxWears,
        rainFriendly: itemRainFriendly,
        price: parsedPrice && !Number.isNaN(parsedPrice) ? parsedPrice : undefined,
        ...(uploaded
          ? {
              imageUrl: uploaded.imageUrl,
              thumbnailUrl: uploaded.thumbnailUrl,
              hasTransparentBg: uploaded.hasTransparentBg
            }
          : {})
      };

      if (editingItem) {
        await apiRequest(`/api/items/${editingItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
      } else {
        await apiRequest('/api/items', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
      }

      setIsItemFormVisible(false);
      await loadDashboardData();
    } catch (err: any) {
      Alert.alert('Save Failed', err.message || 'Could not save clothing item.');
    } finally {
      setIsItemSaving(false);
    }
  };

  // Mobile Create Outfit
  const handleSaveMobileOutfit = async () => {
    if (!newOutfitName.trim()) {
      Alert.alert('Outfit Name Required', 'Please give your outfit a name.');
      return;
    }
    if (selectedOutfitItemIds.length === 0) {
      Alert.alert('Select Items', 'Tap at least one clothing item to include in this outfit.');
      return;
    }

    setIsOutfitSaving(true);
    try {
      await apiRequest('/api/outfits', {
        method: 'POST',
        body: JSON.stringify({
          name: newOutfitName.trim(),
          occasion: newOutfitOccasion,
          season: 'all_season',
          isPublic: false,
          itemIds: selectedOutfitItemIds
        })
      });
      setIsCreateOutfitVisible(false);
      setNewOutfitName('');
      setSelectedOutfitItemIds([]);
      await loadDashboardData();
      Alert.alert('Outfit Created!', `"${newOutfitName.trim()}" is now ready for daily recommendations.`);
    } catch (err: any) {
      Alert.alert('Save Failed', err.message || 'Could not create outfit.');
    } finally {
      setIsOutfitSaving(false);
    }
  };

  // Swap outfit for a specific slot (or primary slot if null)
  const handleSwapOutfit = async (newOutfit: Outfit, targetLogId?: string | null) => {
    setIsLoading(true);
    try {
      const logId = targetLogId ?? todayLogs[0]?.id ?? null;
      if (logId) {
        await apiRequest(`/api/wear-logs/${logId}/confirm`, {
          method: 'POST',
          body: JSON.stringify({
            status: 'worn',
            replacementOutfitId: newOutfit.id
          })
        });
      } else {
        await apiRequest('/api/wear-logs', {
          method: 'POST',
          body: JSON.stringify({
            outfitId: newOutfit.id,
            itemIds: newOutfit.itemIds,
            date: new Date().toISOString().split('T')[0],
            status: 'worn'
          })
        });
      }

      setSwapTargetLogId(undefined);
      Alert.alert('Swapped & Confirmed!', `Switched to "${newOutfit.name}". Wear logged successfully.`);
      await loadDashboardData();
    } catch (err: any) {
      Alert.alert('Swap Error', err.message || 'Failed to swap outfit');
    } finally {
      setIsLoading(false);
    }
  };

  // Add an additional outfit for another event today
  const handleAddOutfitForToday = async (outfit: Outfit, eventTag?: string, markWorn = false) => {
    setIsLoading(true);
    try {
      const today = new Date().toISOString().split('T')[0];

      // Preserve the default first outfit as Slot 1 before adding Slot 2
      if (todayLogs.length === 0 && defaultOutfit) {
        await apiRequest('/api/wear-logs', {
          method: 'POST',
          body: JSON.stringify({
            outfitId: defaultOutfit.id,
            itemIds: defaultOutfit.itemIds,
            date: today,
            status: 'planned'
          })
        });
      }

      await apiRequest('/api/wear-logs', {
        method: 'POST',
        body: JSON.stringify({
          outfitId: outfit.id,
          itemIds: outfit.itemIds,
          date: today,
          status: markWorn ? 'worn' : 'planned',
          eventTag: eventTag?.trim() || undefined
        })
      });

      setIsAddOutfitModalVisible(false);
      setAddEventTag('Date Night');
      setAddMarkWorn(false);
      setActiveTab('today');
      await loadDashboardData();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to add outfit for today');
    } finally {
      setIsLoading(false);
    }
  };

  // Remove an extra outfit slot from today
  const handleRemoveTodaySlot = async (logId: string) => {
    Alert.alert('Remove Outfit', 'Remove this outfit from today?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setIsLoading(true);
          try {
            await apiRequest(`/api/wear-logs/${logId}`, { method: 'DELETE' });
            await loadDashboardData();
          } catch (err: any) {
            Alert.alert('Error', err.message || 'Failed to remove outfit');
          } finally {
            setIsLoading(false);
          }
        }
      }
    ]);
  };

  // Wardrobe & Laundry Actions
  const handleWashItem = async (itemId: string) => {
    setIsLoading(true);
    try {
      await apiRequest(`/api/items/${itemId}/wash`, { method: 'POST' });
      setSelectedItem(null);
      await loadDashboardData();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to mark item as washed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleWashAllDirty = async () => {
    setIsLoading(true);
    try {
      const res = await apiRequest('/api/items/wash-all', { method: 'POST' });
      Alert.alert('Laundry Done!', `Marked ${res.washedCount ?? 'all'} item(s) as clean.`);
      await loadDashboardData();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to wash all items');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteItem = (item: ClothingItem) => {
    Alert.alert('Delete Item', `Are you sure you want to delete "${item.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setIsLoading(true);
          try {
            await apiRequest(`/api/items/${item.id}`, { method: 'DELETE' });
            setSelectedItem(null);
            await loadDashboardData();
          } catch (err: any) {
            Alert.alert('Error', err.message || 'Failed to delete item');
          } finally {
            setIsLoading(false);
          }
        }
      }
    ]);
  };

  const handleDeleteOutfit = (outfit: Outfit) => {
    Alert.alert('Delete Outfit', `Delete "${outfit.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setIsLoading(true);
          try {
            await apiRequest(`/api/outfits/${outfit.id}`, { method: 'DELETE' });
            await loadDashboardData();
          } catch (err: any) {
            Alert.alert('Error', err.message || 'Failed to delete outfit');
          } finally {
            setIsLoading(false);
          }
        }
      }
    ]);
  };

  // Render Login / Register / Reset screen if not connected
  if (!isConnected) {
    const switchAuthMode = (next: MobileAuthMode) => {
      setAuthMode(next);
      setAuthError(null);
      setAuthNotice(null);
      if (next !== 'reset') {
        setResetCodeRequested(false);
      }
    };

    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={styles.loginCard}>
            <Text style={styles.brandTitle}>Trousseau</Text>
            <Text style={styles.brandSubtitle}>
              {authMode === 'reset'
                ? 'Reset Your Password'
                : authMode === 'register'
                ? 'Create Account'
                : 'Companion Mobile App'}
            </Text>

            {authError && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{authError}</Text>
              </View>
            )}

            {authNotice && (
              <View style={styles.noticeBanner}>
                <Text style={styles.noticeBannerText}>{authNotice}</Text>
              </View>
            )}

            <View style={styles.inputGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Server URL (IP or Hostname)</Text>
                <TouchableOpacity onPress={handleTestConnection} disabled={isLoading}>
                  <Text style={styles.inlineLink}>Test Connection</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.input}
                value={serverUrl}
                onChangeText={setServerUrl}
                placeholder="http://192.168.1.50:4000"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
              <Text style={{ fontSize: 11, color: '#78716c', marginTop: 4 }}>
                Enter your self-hosted URL (e.g. http://192.168.1.X:4000 for local Wi-Fi, or https://yourdomain.com).
              </Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>
                {authMode === 'register' ? 'Username' : 'Username or Email'}
              </Text>
              <TextInput
                style={styles.input}
                value={username}
                onChangeText={setUsername}
                placeholder={authMode === 'register' ? 'Username (min 3 chars)' : 'Username or email'}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {authMode === 'register' && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Display Name</Text>
                  <TextInput
                    style={styles.input}
                    value={displayName}
                    onChangeText={setDisplayName}
                    placeholder="e.g. Alex"
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Email (optional)</Text>
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="alex@example.com (optional)"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                  />
                </View>
              </>
            )}

            {authMode !== 'reset' && (
              <View style={styles.inputGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>
                    Password {authMode === 'register' ? '(min 8 chars)' : ''}
                  </Text>
                  {authMode === 'login' && (
                    <TouchableOpacity onPress={() => switchAuthMode('reset')}>
                      <Text style={styles.inlineLink}>Forgot password?</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Password"
                  secureTextEntry
                />
              </View>
            )}

            {authMode === 'reset' && resetCodeRequested && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Reset Code</Text>
                  <TextInput
                    style={styles.input}
                    value={resetCode}
                    onChangeText={setResetCode}
                    placeholder="e.g. A3F9-K2M8"
                    autoCapitalize="characters"
                    autoCorrect={false}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>New Password (min 8 chars)</Text>
                  <TextInput
                    style={styles.input}
                    value={resetNewPassword}
                    onChangeText={setResetNewPassword}
                    placeholder="New password"
                    secureTextEntry
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Confirm New Password</Text>
                  <TextInput
                    style={styles.input}
                    value={resetConfirmPassword}
                    onChangeText={setResetConfirmPassword}
                    placeholder="Confirm new password"
                    secureTextEntry
                  />
                </View>
              </>
            )}

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={
                authMode === 'login'
                  ? handleLogin
                  : authMode === 'register'
                  ? handleRegister
                  : resetCodeRequested
                  ? handleConfirmResetPassword
                  : handleRequestResetCode
              }
              disabled={isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {authMode === 'login'
                    ? 'Connect to Server'
                    : authMode === 'register'
                    ? 'Create Account'
                    : resetCodeRequested
                    ? 'Reset Password'
                    : 'Request Reset Code'}
                </Text>
              )}
            </TouchableOpacity>

            {authMode === 'reset' && !resetCodeRequested && (
              <TouchableOpacity
                style={styles.secondaryLinkBtn}
                onPress={() => setResetCodeRequested(true)}
              >
                <Text style={styles.secondaryLinkText}>Already have a reset code? Enter it now</Text>
              </TouchableOpacity>
            )}

            <View style={styles.authFooter}>
              {authMode === 'reset' ? (
                <TouchableOpacity onPress={() => switchAuthMode('login')}>
                  <Text style={styles.inlineLink}>← Back to Sign In</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => switchAuthMode(authMode === 'register' ? 'login' : 'register')}
                >
                  <Text style={styles.inlineLink}>
                    {authMode === 'register'
                      ? 'Already have an account? Sign In'
                      : "Don't have an account? Create one"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const cleanBase = serverUrl.replace(/\/+$/, '');
  const isDark = theme === 'dark';

  const dirtyItems = allItems.filter(
    (item) => item.status === 'needs_wash' || item.wearsSinceWash >= item.maxWearsBeforeWash
  );

  const filteredWardrobeItems = allItems.filter((item) => {
    const matchesCategory = wardrobeCategory === 'all' || item.category === wardrobeCategory;
    const q = wardrobeSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      (item.brand && item.brand.toLowerCase().includes(q)) ||
      item.category.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  return (
    <SafeAreaView style={[styles.container, isDark && styles.containerDark]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* Header */}
      <View style={[styles.header, isDark && styles.headerDark]}>
        <View>
          <Text style={[styles.headerTitle, isDark && styles.textDark]}>Trousseau</Text>
          <Text style={[styles.headerDate, isDark && styles.subtextDark]}>
            {new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {weather && (
            <View style={styles.weatherBadge}>
              <Text style={styles.weatherTemp}>{formatTemp(weather.tempCurrentC, tempUnit)}</Text>
              <Text style={styles.weatherDesc} numberOfLines={1}>{weather.description}</Text>
            </View>
          )}

          {/* Settings gear icon */}
          <TouchableOpacity
            style={[
              styles.toggleBtn,
              isDark && styles.toggleBtnDark,
              activeTab === 'settings' && { backgroundColor: '#d97706', borderColor: '#d97706' }
            ]}
            onPress={() => setActiveTab((prev) => (prev === 'settings' ? 'today' : 'settings'))}
          >
            <Text style={{ fontSize: 16 }}>⚙️</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Offline / Travel Mode Banner */}
      {isOffline && (
        <View style={[styles.offlineBanner, isDark && styles.offlineBannerDark]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.offlineBannerTitle, isDark && { color: '#fcd34d' }]}>
              ✈️ Offline Mode — Viewing Cached Outfits
            </Text>
            <Text style={[styles.offlineBannerSub, isDark && styles.subtextDark]}>
              {lastSyncedAt
                ? `Last synced ${new Date(lastSyncedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
                : 'Showing last synced wardrobe data'}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.offlineRetryBtn}
            onPress={() => loadDashboardData(undefined, undefined, forecastDays, false)}
            disabled={isLoading}
          >
            <Text style={styles.offlineRetryText}>{isLoading ? '...' : 'Retry'}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Main Tab Content */}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          pullToRefreshEnabled ? (
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handlePullRefresh}
              tintColor={isDark ? '#fbbf24' : '#d97706'}
              colors={['#d97706']}
            />
          ) : undefined
        }
      >
        {/* ======================== TAB 1: TODAY ======================== */}
        {activeTab === 'today' && (
          <View style={{ gap: 16 }}>
            {/* Sample Wardrobe Banner */}
            {allItems.some((i) => i.tags?.includes('sample_demo')) && (
              <View style={[styles.sampleBanner, isDark && styles.offlineBannerDark]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.offlineBannerTitle, isDark && { color: '#fcd34d' }]}>
                    ✨ Sample Wardrobe Active
                  </Text>
                  <Text style={[styles.offlineBannerSub, isDark && styles.subtextDark]}>
                    Explore freely, then clear sample data anytime.
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.offlineRetryBtn}
                  onPress={handleClearSampleWardrobe}
                  disabled={isLoading}
                >
                  <Text style={styles.offlineRetryText}>Clear</Text>
                </TouchableOpacity>
              </View>
            )}

            {dailySlots.length > 0 ? (
              <>
                {dailySlots.map((slot, index) => {
                  const outfit = slot.outfit;
                  if (!outfit) return null;
                  const isWorn = slot.log?.status === 'worn';

                  return (
                    <View key={slot.key} style={[styles.outfitCard, isDark && styles.cardDark]}>
                      <View style={styles.outfitHeader}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 }}>
                          {dailySlots.length > 1 && (
                            <View style={[styles.slotBadge, isDark && styles.slotBadgeDark]}>
                              <Text style={[styles.slotBadgeText, isDark && styles.textDark]}>
                                Outfit {index + 1}
                              </Text>
                            </View>
                          )}
                          <View style={styles.occasionBadge}>
                            <Text style={styles.occasionText}>{outfit.occasion}</Text>
                          </View>
                          {slot.log?.eventTag && (
                            <View style={styles.eventTagBadge}>
                              <Text style={styles.eventTagText}>🏷 {slot.log.eventTag}</Text>
                            </View>
                          )}
                          {isWorn && (
                            <View style={styles.wornBadge}>
                              <Text style={styles.wornBadgeText}>✓ Worn</Text>
                            </View>
                          )}
                        </View>

                        {dailySlots.length > 1 && slot.log && (
                          <TouchableOpacity
                            onPress={() => handleRemoveTodaySlot(slot.log!.id)}
                            style={styles.removeSlotBtn}
                          >
                            <Text style={styles.removeSlotText}>✕</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      <Text style={[styles.outfitName, isDark && styles.textDark]}>{outfit.name}</Text>

                      {/* Items Grid */}
                      <View style={styles.itemsGrid}>
                        {outfit.items?.map((item) => {
                          const imgPath = item.imageUrl || item.thumbnailUrl;
                          return (
                            <TouchableOpacity
                              key={item.id}
                              activeOpacity={imgPath ? 0.75 : 1}
                              onPress={() => {
                                if (imgPath) setLightboxImage({ uri: `${cleanBase}${imgPath}`, title: item.name });
                              }}
                              style={[styles.itemBox, isDark && styles.itemBoxDark]}
                            >
                              {item.thumbnailUrl || item.imageUrl ? (
                                <Image
                                  source={{ uri: `${cleanBase}${item.thumbnailUrl || item.imageUrl}` }}
                                  style={styles.itemImage}
                                  resizeMode="contain"
                                />
                              ) : (
                                <View style={[styles.itemPlaceholder, isDark && styles.itemPlaceholderDark]}>
                                  <Text style={[styles.placeholderText, isDark && styles.subtextDark]}>
                                    {formatCategoryLabel(item.category)}
                                  </Text>
                                </View>
                              )}
                              <Text style={[styles.itemName, isDark && styles.textDark]} numberOfLines={1}>{item.name}</Text>
                              <Text style={[styles.itemWears, isDark && styles.subtextDark]}>
                                {item.wearsSinceWash}/{item.maxWearsBeforeWash} wears
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      {/* Confirmation & Swap Buttons */}
                      <View style={styles.actionsRow}>
                        {!isWorn ? (
                          <TouchableOpacity
                            style={styles.confirmButton}
                            onPress={() => {
                              setConfirmTargetSlot(slot);
                              setConfirmEventTag(slot.log?.eventTag || 'Casual');
                            }}
                            disabled={isLoading}
                          >
                            <Text style={styles.confirmButtonText}>✓ I Wore This</Text>
                          </TouchableOpacity>
                        ) : (
                          <View style={styles.confirmedBox}>
                            <Text style={styles.confirmedText}>✓ Logged & Wear Count Updated</Text>
                          </View>
                        )}

                        <TouchableOpacity
                          style={[styles.swapButton, isDark && { backgroundColor: '#292524', borderColor: '#3b3533' }]}
                          onPress={() => setSwapTargetLogId(slot.log?.id ?? null)}
                        >
                          <Text style={[styles.swapButtonText, isDark && styles.textDark]}>Swap Outfit</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}

                {/* Multi-Event Trigger Card */}
                {allOutfits.length > 0 && (
                  <TouchableOpacity
                    style={[styles.addEventCard, isDark && styles.addEventCardDark]}
                    onPress={() => setIsAddOutfitModalVisible(true)}
                  >
                    <Text style={[styles.addEventTitle, isDark && styles.textDark]}>
                      + Add Outfit for Another Event
                    </Text>
                    <Text style={[styles.addEventSub, isDark && styles.subtextDark]}>
                      Need a second outfit today for dinner, gym, or an evening event?
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            ) : (
              <View style={[styles.outfitCard, isDark && styles.cardDark, { gap: 14 }]}>
                <View style={{ alignItems: 'center' }}>
                  <Text style={{ fontSize: 28, marginBottom: 4 }}>✨</Text>
                  <Text style={[styles.outfitListName, isDark && styles.textDark, { textAlign: 'center' }]}>
                    Welcome to Trousseau
                  </Text>
                  <Text style={[styles.emptyText, isDark && styles.subtextDark, { marginTop: 4 }]}>
                    3 quick steps to unlock daily outfits & automatic laundry tracking:
                  </Text>
                </View>

                <View style={{ gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.stepCard, isDark && styles.itemBoxDark]}
                    onPress={openMobileAddItem}
                  >
                    <Text style={[styles.settingsLabel, isDark && styles.textDark]}>
                      1. Add 3+ Clothes ({Math.min(allItems.length, 3)}/3)
                    </Text>
                    <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                      Snap a photo with your camera or enter a quick name & category.
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.stepCard, isDark && styles.itemBoxDark]}
                    onPress={() => {
                      setSelectedOutfitItemIds([]);
                      setNewOutfitName('');
                      setIsCreateOutfitVisible(true);
                    }}
                  >
                    <Text style={[styles.settingsLabel, isDark && styles.textDark]}>
                      2. Build Your First Outfit ({Math.min(allOutfits.length, 1)}/1)
                    </Text>
                    <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                      Combine your clothes into a look for daily recommendations.
                    </Text>
                  </TouchableOpacity>

                  <View style={[styles.stepCard, isDark && styles.itemBoxDark]}>
                    <Text style={[styles.settingsLabel, isDark && styles.textDark]}>
                      3. Confirm Today's Wear
                    </Text>
                    <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                      Tap "I Wore This" to auto-track wear counts & laundry limits.
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.confirmButton}
                  onPress={handleSeedSampleWardrobe}
                  disabled={isLoading}
                >
                  <Text style={styles.confirmButtonText}>✨ Load Sample Wardrobe to Try</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Upcoming Outfits Forecast (Cached for Offline / Travel) */}
            <View style={{ gap: 10, marginTop: 6 }}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.upcomingSectionTitle, isDark && styles.textDark]}>
                    Upcoming Outfits
                  </Text>
                  <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                    {futureDaysPlan.length > 0
                      ? `Next ${futureDaysPlan.length} day${futureDaysPlan.length === 1 ? '' : 's'} cached for offline travel`
                      : `Synced for ${forecastDays} day${forecastDays === 1 ? '' : 's'} ahead`}
                    {lastSyncedAt
                      ? ` • Synced ${new Date(lastSyncedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
                      : ''}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.smallBtn, isDark && styles.toggleBtnDark]}
                  onPress={() => {
                    setCustomDaysInput(String(forecastDays));
                    setIsDaysModalVisible(true);
                  }}
                >
                  <Text style={[styles.smallBtnText, isDark && styles.textDark]}>
                    📅 {forecastDays}d ▾
                  </Text>
                </TouchableOpacity>
              </View>

              {futureDaysPlan.length > 0 ? (
                futureDaysPlan.map((day, idx) => {
                  const plannedLog = day.plannedLogs?.[0];
                  const displayOutfit =
                    (plannedLog?.outfitId && allOutfits.find((o) => o.id === plannedLog.outfitId)) ||
                    day.recommendedOutfit;
                  const dayLabel =
                    idx === 0
                      ? 'Tomorrow'
                      : new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric'
                        });

                  return (
                    <View key={day.date} style={[styles.upcomingCard, isDark && styles.cardDark]}>
                      <View style={styles.upcomingHeaderRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={[styles.upcomingDateLabel, isDark && styles.textDark]}>{dayLabel}</Text>
                          <Text style={[styles.upcomingDateSub, isDark && styles.subtextDark]}>{day.date}</Text>
                        </View>
                        {plannedLog?.eventTag ? (
                          <View style={styles.eventTagBadge}>
                            <Text style={styles.eventTagText}>🏷 {plannedLog.eventTag}</Text>
                          </View>
                        ) : displayOutfit ? (
                          <View style={styles.occasionBadge}>
                            <Text style={styles.occasionText}>{displayOutfit.occasion}</Text>
                          </View>
                        ) : null}
                      </View>

                      {displayOutfit ? (
                        <>
                          <Text style={[styles.upcomingOutfitName, isDark && styles.textDark]}>
                            {displayOutfit.name}
                            {day.plannedLogs.length > 1 ? ` (+${day.plannedLogs.length - 1} more)` : ''}
                          </Text>

                          {displayOutfit.items && displayOutfit.items.length > 0 && (
                            <ScrollView
                              horizontal
                              showsHorizontalScrollIndicator={false}
                              contentContainerStyle={{ gap: 6, marginTop: 8 }}
                            >
                              {displayOutfit.items.map((item) => {
                                const imgPath = item.imageUrl || item.thumbnailUrl;
                                return (
                                  <TouchableOpacity
                                    key={item.id}
                                    activeOpacity={imgPath ? 0.75 : 1}
                                    onPress={() => {
                                      if (imgPath) setLightboxImage({ uri: `${cleanBase}${imgPath}`, title: item.name });
                                    }}
                                    style={[styles.upcomingThumbChip, isDark && styles.itemBoxDark]}
                                  >
                                    {item.thumbnailUrl || item.imageUrl ? (
                                      <Image
                                        source={{ uri: `${cleanBase}${item.thumbnailUrl || item.imageUrl}` }}
                                        style={styles.upcomingThumbImg}
                                        resizeMode="contain"
                                      />
                                    ) : null}
                                    <Text style={[styles.upcomingThumbText, isDark && styles.textDark]} numberOfLines={1}>
                                      {item.name}
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}
                            </ScrollView>
                          )}
                        </>
                      ) : (
                        <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                          No outfit suggested yet.
                        </Text>
                      )}
                    </View>
                  );
                })
              ) : (
                <View style={[styles.emptyCard, isDark && styles.cardDark, { padding: 18 }]}>
                  <Text style={[styles.emptyText, isDark && styles.subtextDark]}>
                    Pull down to refresh or open Settings to sync your next {forecastDays} days of outfits.
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* ======================== TAB 2: WARDROBE ======================== */}
        {activeTab === 'wardrobe' && (
          <View style={{ gap: 14 }}>
            <View style={styles.sectionHeaderRow}>
              <View>
                <Text style={[styles.sectionTitle, isDark && styles.textDark]}>Wardrobe</Text>
                <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                  {filteredWardrobeItems.length} of {allItems.length} items
                </Text>
              </View>
              <TouchableOpacity
                style={styles.addHeaderBtn}
                onPress={openMobileAddItem}
              >
                <Text style={styles.addHeaderBtnText}>+ Add Item</Text>
              </TouchableOpacity>
            </View>

            {/* Search Input */}
            <TextInput
              style={[styles.searchInput, isDark && styles.searchInputDark]}
              value={wardrobeSearch}
              onChangeText={setWardrobeSearch}
              placeholder="Search items by name, brand, or category..."
              placeholderTextColor={isDark ? '#78716c' : '#a8a29e'}
            />

            {/* Category Filter Pills */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {WARDROBE_CATEGORIES.map((cat) => {
                const selected = wardrobeCategory === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => setWardrobeCategory(cat)}
                    style={[
                      styles.filterPill,
                      isDark && styles.filterPillDark,
                      selected && styles.filterPillActive
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        isDark && styles.subtextDark,
                        selected && styles.filterPillTextActive
                      ]}
                    >
                      {formatCategoryLabel(cat)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {filteredWardrobeItems.length === 0 ? (
              <View style={[styles.emptyCard, isDark && styles.cardDark]}>
                <Text style={[styles.emptyTitle, isDark && styles.textDark]}>No Items Found</Text>
                <Text style={[styles.emptyText, isDark && styles.subtextDark]}>
                  Try clearing your search or category filter.
                </Text>
              </View>
            ) : (
              <View style={styles.itemsGrid}>
                {filteredWardrobeItems.map((item) => {
                  const isDirty = item.status === 'needs_wash' || item.wearsSinceWash >= item.maxWearsBeforeWash;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.itemBox, isDark && styles.itemBoxDark]}
                      onPress={() => setSelectedItem(item)}
                    >
                      <View style={styles.itemCardTopRow}>
                        <Text style={styles.itemCategoryTag}>{formatCategoryLabel(item.category).toUpperCase()}</Text>
                        <View style={[styles.statusDot, { backgroundColor: isDirty ? '#ef4444' : '#10b981' }]} />
                      </View>

                      {item.thumbnailUrl || item.imageUrl ? (
                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() =>
                            setLightboxImage({
                              uri: `${cleanBase}${item.imageUrl || item.thumbnailUrl}`,
                              title: item.name
                            })
                          }
                        >
                          <Image
                            source={{ uri: `${cleanBase}${item.thumbnailUrl || item.imageUrl}` }}
                            style={styles.itemImage}
                            resizeMode="contain"
                          />
                        </TouchableOpacity>
                      ) : (
                        <View style={[styles.itemPlaceholder, isDark && styles.itemPlaceholderDark]}>
                          <Text style={[styles.placeholderText, isDark && styles.subtextDark]}>
                            {formatCategoryLabel(item.category)}
                          </Text>
                        </View>
                      )}

                      <Text style={[styles.itemName, isDark && styles.textDark]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      {item.brand ? (
                        <Text style={[styles.itemBrand, isDark && styles.subtextDark]} numberOfLines={1}>
                          {item.brand}
                        </Text>
                      ) : null}
                      <Text style={[styles.itemWears, isDirty ? { color: '#ef4444', fontWeight: '700' } : isDark && styles.subtextDark]}>
                        {item.wearsSinceWash}/{item.maxWearsBeforeWash} wears {isDirty ? '• Wash' : ''}
                      </Text>
                      {item.costPerWear !== undefined && item.costPerWear !== null && (
                        <Text style={styles.cpwText}>${item.costPerWear.toFixed(2)}/wear</Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* ======================== TAB 3: OUTFITS ======================== */}
        {activeTab === 'outfits' && (
          <View style={{ gap: 14 }}>
            <View style={styles.sectionHeaderRow}>
              <View>
                <Text style={[styles.sectionTitle, isDark && styles.textDark]}>Saved Outfits</Text>
                <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                  {allOutfits.length} outfit{allOutfits.length === 1 ? '' : 's'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.addHeaderBtn}
                onPress={() => {
                  setSelectedOutfitItemIds([]);
                  setNewOutfitName('');
                  setNewOutfitOccasion('casual');
                  setIsCreateOutfitVisible(true);
                }}
              >
                <Text style={styles.addHeaderBtnText}>+ New Outfit</Text>
              </TouchableOpacity>
            </View>

            {allOutfits.length === 0 ? (
              <View style={[styles.emptyCard, isDark && styles.cardDark]}>
                <Text style={[styles.emptyTitle, isDark && styles.textDark]}>No Outfits Yet</Text>
                <Text style={[styles.emptyText, isDark && styles.subtextDark]}>
                  Create outfits in the web app to see and wear them here.
                </Text>
              </View>
            ) : (
              allOutfits.map((outfit) => {
                const hasDirtyItem = outfit.items?.some(
                  (it) => it.status === 'needs_wash' || it.wearsSinceWash >= it.maxWearsBeforeWash
                );

                return (
                  <View key={outfit.id} style={[styles.outfitCard, isDark && styles.cardDark]}>
                    <View style={styles.outfitHeader}>
                      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                        <View style={styles.occasionBadge}>
                          <Text style={styles.occasionText}>{outfit.occasion}</Text>
                        </View>
                        {hasDirtyItem && (
                          <View style={styles.dirtyBadge}>
                            <Text style={styles.dirtyBadgeText}>Laundry Needed</Text>
                          </View>
                        )}
                      </View>
                      <TouchableOpacity onPress={() => handleDeleteOutfit(outfit)}>
                        <Text style={{ color: '#ef4444', fontSize: 12, fontWeight: '600' }}>Delete</Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={[styles.outfitListName, isDark && styles.textDark]}>{outfit.name}</Text>
                    <Text style={[styles.sectionSub, isDark && styles.subtextDark, { marginBottom: 12 }]}>
                      {outfit.items?.length || outfit.itemIds.length} items • Worn {outfit.wearCount ?? 0} time{(outfit.wearCount ?? 0) === 1 ? '' : 's'}
                    </Text>

                    {/* Thumbnails strip */}
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 14 }}>
                      {outfit.items?.map((item) => {
                        const imgPath = item.imageUrl || item.thumbnailUrl;
                        return (
                          <TouchableOpacity
                            key={item.id}
                            activeOpacity={imgPath ? 0.75 : 1}
                            onPress={() => {
                              if (imgPath) setLightboxImage({ uri: `${cleanBase}${imgPath}`, title: item.name });
                            }}
                            style={[styles.miniItemCard, isDark && styles.itemBoxDark]}
                          >
                            {item.thumbnailUrl || item.imageUrl ? (
                              <Image
                                source={{ uri: `${cleanBase}${item.thumbnailUrl || item.imageUrl}` }}
                                style={styles.miniItemImage}
                                resizeMode="contain"
                              />
                            ) : (
                              <View style={[styles.miniItemPlaceholder, isDark && styles.itemPlaceholderDark]}>
                                <Text style={[styles.placeholderText, isDark && styles.subtextDark]}>
                                  {formatCategoryLabel(item.category).slice(0, 4)}
                                </Text>
                              </View>
                            )}
                            <Text style={[styles.miniItemName, isDark && styles.textDark]} numberOfLines={1}>
                              {item.name}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>

                    {/* Quick actions */}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TouchableOpacity
                        style={[styles.confirmButton, { flex: 1, paddingVertical: 10 }]}
                        onPress={() => handleSwapOutfit(outfit, todayLogs[0]?.id ?? null)}
                      >
                        <Text style={[styles.confirmButtonText, { fontSize: 13 }]}>Wear Today</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.swapButton,
                          { flex: 1, paddingVertical: 10 },
                          isDark && { backgroundColor: '#292524', borderColor: '#3b3533' }
                        ]}
                        onPress={() => handleAddOutfitForToday(outfit, outfit.occasion, false)}
                      >
                        <Text style={[styles.swapButtonText, { fontSize: 13 }, isDark && styles.textDark]}>
                          + Add to Today
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}

        {/* ======================== TAB 4: LAUNDRY BIN ======================== */}
        {activeTab === 'laundry' && (
          <View style={{ gap: 14 }}>
            <View style={styles.sectionHeaderRow}>
              <View>
                <Text style={[styles.sectionTitle, isDark && styles.textDark]}>Laundry Bin</Text>
                <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                  {dirtyItems.length} item{dirtyItems.length === 1 ? '' : 's'} need washing
                </Text>
              </View>
              {dirtyItems.length > 0 && (
                <TouchableOpacity
                  style={styles.washAllBtn}
                  onPress={handleWashAllDirty}
                  disabled={isLoading}
                >
                  <Text style={styles.washAllBtnText}>🧺 Wash All ({dirtyItems.length})</Text>
                </TouchableOpacity>
              )}
            </View>

            {dirtyItems.length === 0 ? (
              <View style={[styles.emptyCard, isDark && styles.cardDark]}>
                <Text style={{ fontSize: 32, marginBottom: 8 }}>✨</Text>
                <Text style={[styles.emptyTitle, isDark && styles.textDark]}>Laundry Bin is Empty!</Text>
                <Text style={[styles.emptyText, isDark && styles.subtextDark]}>
                  All your clothes are clean and ready to wear.
                </Text>
              </View>
            ) : (
              dirtyItems.map((item) => (
                <View key={item.id} style={[styles.laundryRow, isDark && styles.cardDark]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                    {item.thumbnailUrl || item.imageUrl ? (
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() =>
                          setLightboxImage({
                            uri: `${cleanBase}${item.imageUrl || item.thumbnailUrl}`,
                            title: item.name
                          })
                        }
                      >
                        <Image
                          source={{ uri: `${cleanBase}${item.thumbnailUrl || item.imageUrl}` }}
                          style={styles.laundryThumb}
                          resizeMode="contain"
                        />
                      </TouchableOpacity>
                    ) : (
                      <View style={[styles.laundryThumbPlaceholder, isDark && styles.itemPlaceholderDark]}>
                        <Text style={[styles.placeholderText, isDark && styles.subtextDark]}>
                          {formatCategoryLabel(item.category).slice(0, 4)}
                        </Text>
                      </View>
                    )}

                    <View style={{ flex: 1 }}>
                      <Text style={[styles.laundryItemName, isDark && styles.textDark]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                        {formatCategoryLabel(item.category)} • {item.wearsSinceWash}/{item.maxWearsBeforeWash} wears
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.washBtn}
                    onPress={() => handleWashItem(item.id)}
                    disabled={isLoading}
                  >
                    <Text style={styles.washBtnText}>Mark Clean</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        )}

        {/* ======================== TAB 5: SETTINGS ======================== */}
        {activeTab === 'settings' && (
          <View style={{ gap: 14 }}>
            <View style={styles.sectionHeaderRow}>
              <View>
                <Text style={[styles.sectionTitle, isDark && styles.textDark]}>Settings</Text>
                <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                  Preferences, sync controls, and account
                </Text>
              </View>
            </View>

            {/* Preferences Card */}
            <View style={[styles.outfitCard, isDark && styles.cardDark, { gap: 16 }]}>
              {/* Temperature Unit */}
              <View style={styles.settingsRow}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={[styles.settingsLabel, isDark && styles.textDark]}>Temperature Format</Text>
                  <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>Fahrenheit (°F) or Celsius (°C)</Text>
                </View>
                <View style={[styles.segmentedControl, isDark && styles.itemBoxDark]}>
                  <TouchableOpacity
                    style={[styles.segmentedBtn, tempUnit === 'F' && styles.segmentedBtnActive]}
                    onPress={() => handleSetTempUnit('F')}
                  >
                    <Text style={[styles.segmentedText, isDark && styles.subtextDark, tempUnit === 'F' && styles.segmentedTextActive]}>
                      °F
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.segmentedBtn, tempUnit === 'C' && styles.segmentedBtnActive]}
                    onPress={() => handleSetTempUnit('C')}
                  >
                    <Text style={[styles.segmentedText, isDark && styles.subtextDark, tempUnit === 'C' && styles.segmentedTextActive]}>
                      °C
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={[styles.settingsDivider, isDark && { backgroundColor: '#292524' }]} />

              {/* Theme */}
              <View style={styles.settingsRow}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={[styles.settingsLabel, isDark && styles.textDark]}>Appearance</Text>
                  <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>Light or Dark mode</Text>
                </View>
                <View style={[styles.segmentedControl, isDark && styles.itemBoxDark]}>
                  <TouchableOpacity
                    style={[styles.segmentedBtn, theme === 'light' && styles.segmentedBtnActive]}
                    onPress={() => handleSetTheme('light')}
                  >
                    <Text style={[styles.segmentedText, isDark && styles.subtextDark, theme === 'light' && styles.segmentedTextActive]}>
                      ☀️ Light
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.segmentedBtn, theme === 'dark' && styles.segmentedBtnActive]}
                    onPress={() => handleSetTheme('dark')}
                  >
                    <Text style={[styles.segmentedText, isDark && styles.subtextDark, theme === 'dark' && styles.segmentedTextActive]}>
                      🌙 Dark
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={[styles.settingsDivider, isDark && { backgroundColor: '#292524' }]} />

              {/* Pull Down to Sync toggle */}
              <View style={styles.settingsRow}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={[styles.settingsLabel, isDark && styles.textDark]}>Pull Down to Sync</Text>
                  <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                    Drag down on any tab to refresh from server
                  </Text>
                </View>
                <Switch
                  value={pullToRefreshEnabled}
                  onValueChange={handleTogglePullToRefresh}
                  trackColor={{ false: '#d6d3d1', true: '#f59e0b' }}
                  thumbColor={pullToRefreshEnabled ? '#fff' : '#f5f5f4'}
                />
              </View>

              <View style={[styles.settingsDivider, isDark && { backgroundColor: '#292524' }]} />

              {/* Offline Forecast Days */}
              <View style={styles.settingsRow}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={[styles.settingsLabel, isDark && styles.textDark]}>Offline Outfit Forecast</Text>
                  <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                    Caches {forecastDays} upcoming day{forecastDays === 1 ? '' : 's'} for travel
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.smallBtn, isDark && styles.toggleBtnDark]}
                  onPress={() => {
                    setCustomDaysInput(String(forecastDays));
                    setIsDaysModalVisible(true);
                  }}
                >
                  <Text style={[styles.smallBtnText, isDark && styles.textDark]}>📅 {forecastDays}d ▾</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Sync & Account Actions Card */}
            <View style={[styles.outfitCard, isDark && styles.cardDark, { gap: 10 }]}>
              <Text style={[styles.sectionSub, isDark && styles.subtextDark, { marginBottom: 4 }]}>
                {lastSyncedAt
                  ? `Last synced: ${new Date(lastSyncedAt).toLocaleString()}`
                  : 'Not synced yet'}
              </Text>

              <TouchableOpacity
                style={styles.confirmButton}
                onPress={() => loadDashboardData(undefined, undefined, forecastDays, false)}
                disabled={isLoading}
              >
                <Text style={styles.confirmButtonText}>
                  {isLoading ? 'Syncing...' : '↻ Sync Now'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.swapButton, isDark && { backgroundColor: '#292524', borderColor: '#3b3533' }]}
                onPress={() => {
                  setChangePwError(null);
                  setCurrentPassword('');
                  setNewPassword('');
                  setConfirmNewPassword('');
                  setIsChangePwVisible(true);
                }}
              >
                <Text style={[styles.swapButtonText, isDark && styles.textDark]}>🔑 Reset / Change Password</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.swapButton, { borderColor: '#fecaca', backgroundColor: isDark ? '#2a1515' : '#fef2f2' }]}
                onPress={() => {
                  Alert.alert('Disconnect', 'Do you want to disconnect and switch servers?', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Disconnect', style: 'destructive', onPress: handleLogout }
                  ]);
                }}
              >
                <Text style={{ color: '#ef4444', fontSize: 13, fontWeight: '700' }}>🚪 Change Server / Disconnect</Text>
              </TouchableOpacity>
            </View>

            {/* How Trousseau Works Quick Guide */}
            <View style={[styles.outfitCard, isDark && styles.cardDark, { gap: 10 }]}>
              <Text style={[styles.settingsLabel, isDark && styles.textDark]}>How Trousseau Works</Text>
              <Text style={[styles.sectionSub, isDark && styles.subtextDark, { lineHeight: 18 }]}>
                1. Add Clothes — Snap photos in Wardrobe (+ Add Item). Adding prices unlocks Cost-Per-Wear.{'\n'}
                2. Build Outfits — Combine items in Outfits (+ New Outfit) by occasion.{'\n'}
                3. Confirm Wear — Tap "I Wore This" on Today. Add extra outfits for multi-event days.{'\n'}
                4. Automatic Laundry & Travel — Items move to Laundry when they hit their wear limit, and upcoming days are cached offline for travel.
              </Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Bottom Tab Navigation Bar */}
      <View style={[styles.tabBar, isDark && styles.tabBarDark]}>
        {(
          [
            { id: 'today', label: 'Today', icon: '✨' },
            { id: 'wardrobe', label: 'Wardrobe', icon: '👕' },
            { id: 'outfits', label: 'Outfits', icon: '🧥' },
            { id: 'laundry', label: 'Laundry', icon: '🧺', badge: dirtyItems.length }
          ] as { id: MobileTab; label: string; icon: string; badge?: number }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={styles.tabItem}
              onPress={() => setActiveTab(tab.id)}
            >
              <View style={{ position: 'relative' }}>
                <Text style={{ fontSize: 18 }}>{tab.icon}</Text>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <View style={styles.tabBadge}>
                    <Text style={styles.tabBadgeText}>{tab.badge > 99 ? '99+' : tab.badge}</Text>
                  </View>
                )}
              </View>
              <Text
                style={[
                  styles.tabLabel,
                  isDark && styles.subtextDark,
                  active && styles.tabLabelActive
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ======================== MODAL: WARDROBE ITEM DETAIL ======================== */}
      <Modal
        visible={selectedItem !== null}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setSelectedItem(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, isDark && styles.cardDark]}>
            {selectedItem && (
              <>
                <View style={[styles.modalHeader, isDark && { borderBottomColor: '#292524' }]}>
                  <Text style={[styles.modalTitle, isDark && styles.textDark]} numberOfLines={1}>
                    {selectedItem.name}
                  </Text>
                  <TouchableOpacity onPress={() => setSelectedItem(null)}>
                    <Text style={styles.closeText}>Close</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView style={{ paddingVertical: 14 }}>
                  <View style={{ alignItems: 'center', marginBottom: 16 }}>
                    {selectedItem.imageUrl || selectedItem.thumbnailUrl ? (
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() =>
                          setLightboxImage({
                            uri: `${cleanBase}${selectedItem.imageUrl || selectedItem.thumbnailUrl}`,
                            title: selectedItem.name
                          })
                        }
                        style={{ alignItems: 'center' }}
                      >
                        <Image
                          source={{ uri: `${cleanBase}${selectedItem.imageUrl || selectedItem.thumbnailUrl}` }}
                          style={{ width: 170, height: 170, borderRadius: 16 }}
                          resizeMode="contain"
                        />
                        <Text style={[styles.sectionSub, isDark && styles.subtextDark, { marginTop: 4 }]}>
                          🔍 Tap photo to enlarge
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={[styles.itemPlaceholder, { width: 120, height: 120 }, isDark && styles.itemPlaceholderDark]}>
                        <Text style={[styles.placeholderText, isDark && styles.subtextDark]}>
                          {formatCategoryLabel(selectedItem.category)}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={[styles.detailStatsRow, isDark && styles.itemBoxDark]}>
                    <View style={{ alignItems: 'center', flex: 1 }}>
                      <Text style={[styles.detailStatLabel, isDark && styles.subtextDark]}>CATEGORY</Text>
                      <Text style={[styles.detailStatValue, isDark && styles.textDark]}>
                        {formatCategoryLabel(selectedItem.category)}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'center', flex: 1 }}>
                      <Text style={[styles.detailStatLabel, isDark && styles.subtextDark]}>WEARS</Text>
                      <Text style={[styles.detailStatValue, isDark && styles.textDark]}>
                        {selectedItem.wearsSinceWash}/{selectedItem.maxWearsBeforeWash}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'center', flex: 1 }}>
                      <Text style={[styles.detailStatLabel, isDark && styles.subtextDark]}>STATUS</Text>
                      <Text style={[styles.detailStatValue, { color: selectedItem.status === 'needs_wash' ? '#ef4444' : '#10b981' }]}>
                        {selectedItem.status === 'needs_wash' ? 'Needs Wash' : 'Clean'}
                      </Text>
                    </View>
                  </View>

                  {selectedItem.brand && (
                    <Text style={[styles.sectionSub, isDark && styles.subtextDark, { marginTop: 10, textAlign: 'center' }]}>
                      Brand: {selectedItem.brand}
                    </Text>
                  )}
                  {selectedItem.price != null && (
                    <Text style={[styles.sectionSub, isDark && styles.subtextDark, { marginTop: 4, textAlign: 'center' }]}>
                      Price: ${selectedItem.price.toFixed(2)}
                      {selectedItem.costPerWear != null ? ` • CPW: $${selectedItem.costPerWear.toFixed(2)}/wear` : ''}
                    </Text>
                  )}

                  <View style={{ gap: 10, marginTop: 18 }}>
                    <TouchableOpacity
                      style={[styles.swapButton, isDark && { backgroundColor: '#292524', borderColor: '#3b3533' }]}
                      onPress={() => openMobileEditItem(selectedItem)}
                      disabled={isLoading}
                    >
                      <Text style={[styles.swapButtonText, isDark && styles.textDark]}>✏️ Edit Item</Text>
                    </TouchableOpacity>

                    {(selectedItem.wearsSinceWash > 0 || selectedItem.status === 'needs_wash') && (
                      <TouchableOpacity
                        style={styles.confirmButton}
                        onPress={() => handleWashItem(selectedItem.id)}
                        disabled={isLoading}
                      >
                        <Text style={styles.confirmButtonText}>🧺 Mark Clean / Washed</Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={[styles.swapButton, { borderColor: '#fecaca', backgroundColor: '#fef2f2' }]}
                      onPress={() => handleDeleteItem(selectedItem)}
                      disabled={isLoading}
                    >
                      <Text style={{ color: '#dc2626', fontWeight: '700', fontSize: 13 }}>Delete Item</Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* ======================== MODAL: CONFIRM WEAR WITH EVENT TAG ======================== */}
      <Modal
        visible={confirmTargetSlot !== null}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setConfirmTargetSlot(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, isDark && styles.cardDark]}>
            <View style={[styles.modalHeader, isDark && { borderBottomColor: '#292524' }]}>
              <Text style={[styles.modalTitle, isDark && styles.textDark]}>Confirm Today's Look</Text>
              <TouchableOpacity onPress={() => setConfirmTargetSlot(null)}>
                <Text style={styles.closeText}>Cancel</Text>
              </TouchableOpacity>
            </View>

            <View style={{ paddingVertical: 14, gap: 12 }}>
              <Text style={[styles.outfitListName, isDark && styles.textDark]}>
                {confirmTargetSlot?.outfit?.name}
              </Text>

              <Text style={[styles.label, isDark && styles.subtextDark]}>Event / Setting</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {EVENT_TAG_PRESETS.map((tag) => {
                  const active = confirmEventTag === tag;
                  return (
                    <TouchableOpacity
                      key={tag}
                      onPress={() => setConfirmEventTag(tag)}
                      style={[
                        styles.filterPill,
                        isDark && styles.filterPillDark,
                        active && styles.filterPillActive
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          isDark && styles.subtextDark,
                          active && styles.filterPillTextActive
                        ]}
                      >
                        {tag}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={styles.confirmButton}
                onPress={() => confirmTargetSlot && handleConfirmSlotWorn(confirmTargetSlot, confirmEventTag)}
                disabled={isLoading}
              >
                <Text style={styles.confirmButtonText}>✓ Confirm & Log Wear</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ======================== MODAL: ADD ADDITIONAL OUTFIT FOR TODAY ======================== */}
      <Modal
        visible={isAddOutfitModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsAddOutfitModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, isDark && styles.cardDark]}>
            <View style={[styles.modalHeader, isDark && { borderBottomColor: '#292524' }]}>
              <Text style={[styles.modalTitle, isDark && styles.textDark]}>Add Another Outfit Today</Text>
              <TouchableOpacity onPress={() => setIsAddOutfitModalVisible(false)}>
                <Text style={styles.closeText}>Close</Text>
              </TouchableOpacity>
            </View>

            <View style={{ paddingTop: 12, gap: 10 }}>
              <Text style={[styles.label, isDark && styles.subtextDark]}>Event / Setting</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {EVENT_TAG_PRESETS.map((tag) => {
                  const active = addEventTag === tag;
                  return (
                    <TouchableOpacity
                      key={tag}
                      onPress={() => setAddEventTag(tag)}
                      style={[
                        styles.filterPill,
                        isDark && styles.filterPillDark,
                        active && styles.filterPillActive
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          isDark && styles.subtextDark,
                          active && styles.filterPillTextActive
                        ]}
                      >
                        {tag}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <TextInput
                style={[styles.searchInput, isDark && styles.searchInputDark]}
                value={addEventTag}
                onChangeText={setAddEventTag}
                placeholder="Custom event name (e.g. Evening Gala)..."
                placeholderTextColor={isDark ? '#78716c' : '#a8a29e'}
              />

              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}
                onPress={() => setAddMarkWorn((prev) => !prev)}
              >
                <Text style={{ fontSize: 16 }}>{addMarkWorn ? '☑️' : '⬜'}</Text>
                <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                  Mark as already worn now
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList}>
              {allOutfits.map((outfit) => (
                <TouchableOpacity
                  key={outfit.id}
                  style={[styles.modalOutfitItem, isDark && styles.itemBoxDark]}
                  onPress={() => handleAddOutfitForToday(outfit, addEventTag, addMarkWorn)}
                >
                  <Text style={styles.modalOutfitOccasion}>{outfit.occasion.toUpperCase()}</Text>
                  <Text style={[styles.modalOutfitName, isDark && styles.textDark]}>{outfit.name}</Text>
                  <Text style={[styles.modalOutfitSub, isDark && styles.subtextDark]}>
                    {outfit.items?.length || outfit.itemIds.length} items
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ======================== MODAL: CHANGE PASSWORD ======================== */}
      <Modal
        visible={isChangePwVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsChangePwVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, isDark && styles.cardDark]}>
            <View style={[styles.modalHeader, isDark && { borderBottomColor: '#292524' }]}>
              <Text style={[styles.modalTitle, isDark && styles.textDark]}>Reset / Change Password</Text>
              <TouchableOpacity onPress={() => setIsChangePwVisible(false)}>
                <Text style={styles.closeText}>Close</Text>
              </TouchableOpacity>
            </View>

            <View style={{ paddingTop: 14 }}>
              {changePwError && (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorBannerText}>{changePwError}</Text>
                </View>
              )}

              <View style={styles.inputGroup}>
                <Text style={[styles.label, isDark && styles.subtextDark]}>Current Password</Text>
                <TextInput
                  style={[styles.input, isDark && styles.searchInputDark]}
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  placeholder="Current password"
                  placeholderTextColor="#78716c"
                  secureTextEntry
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.label, isDark && styles.subtextDark]}>New Password (min 8 chars)</Text>
                <TextInput
                  style={[styles.input, isDark && styles.searchInputDark]}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="New password"
                  placeholderTextColor="#78716c"
                  secureTextEntry
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.label, isDark && styles.subtextDark]}>Confirm New Password</Text>
                <TextInput
                  style={[styles.input, isDark && styles.searchInputDark]}
                  value={confirmNewPassword}
                  onChangeText={setConfirmNewPassword}
                  placeholder="Confirm new password"
                  placeholderTextColor="#78716c"
                  secureTextEntry
                />
              </View>

              <TouchableOpacity
                style={styles.primaryButton}
                onPress={handleChangePassword}
                disabled={changePwLoading}
              >
                {changePwLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryButtonText}>Update Password</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ======================== MODAL: FORECAST SYNC DAYS PICKER ======================== */}
      <Modal
        visible={isDaysModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsDaysModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, isDark && styles.cardDark]}>
            <View style={[styles.modalHeader, isDark && { borderBottomColor: '#292524' }]}>
              <Text style={[styles.modalTitle, isDark && styles.textDark]}>Offline Outfit Forecast</Text>
              <TouchableOpacity onPress={() => setIsDaysModalVisible(false)}>
                <Text style={styles.closeText}>Close</Text>
              </TouchableOpacity>
            </View>

            <View style={{ paddingVertical: 14, gap: 14 }}>
              <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                Choose how many upcoming days of outfits to fetch and cache on your phone whenever you sync (1–30 days). Great for trips without internet!
              </Text>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {FORECAST_DAY_PRESETS.map((d) => {
                  const active = forecastDays === d;
                  return (
                    <TouchableOpacity
                      key={d}
                      onPress={() => handleSaveForecastDays(d)}
                      style={[
                        styles.filterPill,
                        isDark && styles.filterPillDark,
                        active && styles.filterPillActive
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          isDark && styles.subtextDark,
                          active && styles.filterPillTextActive
                        ]}
                      >
                        {d} days
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput
                  style={[styles.searchInput, isDark && styles.searchInputDark, { flex: 1 }]}
                  value={customDaysInput}
                  onChangeText={setCustomDaysInput}
                  keyboardType="number-pad"
                  placeholder="Custom days (1-30)"
                  placeholderTextColor={isDark ? '#78716c' : '#a8a29e'}
                />
                <TouchableOpacity
                  style={[styles.confirmButton, { paddingHorizontal: 18, paddingVertical: 11 }]}
                  onPress={() => handleSaveForecastDays(parseInt(customDaysInput, 10) || 7)}
                >
                  <Text style={[styles.confirmButtonText, { fontSize: 13 }]}>Save & Sync</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* ======================== MODAL: OUTFIT SWAPPER ======================== */}
      <Modal
        visible={swapTargetLogId !== undefined}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setSwapTargetLogId(undefined)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, isDark && styles.cardDark]}>
            <View style={[styles.modalHeader, isDark && { borderBottomColor: '#292524' }]}>
              <Text style={[styles.modalTitle, isDark && styles.textDark]}>Select Outfit</Text>
              <TouchableOpacity onPress={() => setSwapTargetLogId(undefined)}>
                <Text style={styles.closeText}>Close</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList}>
              {allOutfits.map((outfit) => (
                <TouchableOpacity
                  key={outfit.id}
                  style={[styles.modalOutfitItem, isDark && styles.itemBoxDark]}
                  onPress={() => handleSwapOutfit(outfit, swapTargetLogId)}
                >
                  <Text style={styles.modalOutfitOccasion}>{outfit.occasion.toUpperCase()}</Text>
                  <Text style={[styles.modalOutfitName, isDark && styles.textDark]}>{outfit.name}</Text>
                  <Text style={[styles.modalOutfitSub, isDark && styles.subtextDark]}>
                    {outfit.items?.length || outfit.itemIds.length} items
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
      {/* ======================== MODAL: ADD / EDIT CLOTHING ITEM (CAMERA & QUICK ADD) ======================== */}
      <Modal
        visible={isItemFormVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsItemFormVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, isDark && styles.cardDark]}>
            <View style={[styles.modalHeader, isDark && { borderBottomColor: '#292524' }]}>
              <Text style={[styles.modalTitle, isDark && styles.textDark]}>
                {editingItem ? 'Edit Clothing Item' : 'Add Clothing Item'}
              </Text>
              <TouchableOpacity onPress={() => setIsItemFormVisible(false)}>
                <Text style={styles.closeText}>Cancel</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ paddingVertical: 14 }} keyboardShouldPersistTaps="handled">
              {/* Photo Capture / Gallery Picker */}
              <View style={{ marginBottom: 14 }}>
                <Text style={[styles.label, isDark && styles.subtextDark]}>Item Photo</Text>
                {(itemPhotoUri || editingItem?.imageUrl || editingItem?.thumbnailUrl) && (
                  <View style={{ alignItems: 'center', marginBottom: 10 }}>
                    <Image
                      source={{
                        uri: itemPhotoUri || `${cleanBase}${editingItem?.imageUrl || editingItem?.thumbnailUrl}`
                      }}
                      style={{ width: 120, height: 120, borderRadius: 14 }}
                      resizeMode="contain"
                    />
                  </View>
                )}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.swapButton, { flex: 1, paddingVertical: 10 }, isDark && { backgroundColor: '#292524', borderColor: '#3b3533' }]}
                    onPress={() => handlePickItemPhoto('camera')}
                  >
                    <Text style={[styles.swapButtonText, isDark && styles.textDark]}>📷 Take Photo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.swapButton, { flex: 1, paddingVertical: 10 }, isDark && { backgroundColor: '#292524', borderColor: '#3b3533' }]}
                    onPress={() => handlePickItemPhoto('gallery')}
                  >
                    <Text style={[styles.swapButtonText, isDark && styles.textDark]}>🖼️ Gallery</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Item Name */}
              <View style={styles.inputGroup}>
                <Text style={[styles.label, isDark && styles.subtextDark]}>Item Name *</Text>
                <TextInput
                  style={[styles.input, isDark && styles.searchInputDark]}
                  value={itemName}
                  onChangeText={setItemName}
                  placeholder="e.g. Oxford Cotton Shirt"
                  placeholderTextColor="#78716c"
                />
              </View>

              {/* Category Picker */}
              <View style={styles.inputGroup}>
                <Text style={[styles.label, isDark && styles.subtextDark]}>Category *</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {ClothingCategories.map((cat) => {
                    const active = itemCategory === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        onPress={() => {
                          setItemCategory(cat);
                          if (!editingItem) setItemMaxWears(String(DEFAULT_MAX_WEARS[cat]));
                        }}
                        style={[
                          styles.filterPill,
                          isDark && styles.filterPillDark,
                          active && styles.filterPillActive
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            isDark && styles.subtextDark,
                            active && styles.filterPillTextActive
                          ]}
                        >
                          {formatCategoryLabel(cat)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Collapsible Optional Details */}
              <TouchableOpacity
                style={[styles.swapButton, { marginBottom: 14, paddingVertical: 10 }, isDark && { backgroundColor: '#292524', borderColor: '#3b3533' }]}
                onPress={() => setShowItemAdvanced((prev) => !prev)}
              >
                <Text style={[styles.swapButtonText, isDark && styles.textDark]}>
                  {showItemAdvanced ? '▲ Hide Optional Details' : '▼ More Details (Brand, Size, Price, Wash Limit)'}
                </Text>
              </TouchableOpacity>

              {showItemAdvanced && (
                <View style={{ gap: 12, marginBottom: 14 }}>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.label, isDark && styles.subtextDark]}>Brand</Text>
                      <TextInput
                        style={[styles.input, isDark && styles.searchInputDark]}
                        value={itemBrand}
                        onChangeText={setItemBrand}
                        placeholder="e.g. Uniqlo"
                        placeholderTextColor="#78716c"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.label, isDark && styles.subtextDark]}>Size</Text>
                      <TextInput
                        style={[styles.input, isDark && styles.searchInputDark]}
                        value={itemSize}
                        onChangeText={setItemSize}
                        placeholder="e.g. M, 32/30"
                        placeholderTextColor="#78716c"
                      />
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.label, isDark && styles.subtextDark]}>Price ($ for CPW)</Text>
                      <TextInput
                        style={[styles.input, isDark && styles.searchInputDark]}
                        value={itemPrice}
                        onChangeText={setItemPrice}
                        keyboardType="decimal-pad"
                        placeholder="e.g. 65.00"
                        placeholderTextColor="#78716c"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.label, isDark && styles.subtextDark]}>Wears Before Wash</Text>
                      <TextInput
                        style={[styles.input, isDark && styles.searchInputDark]}
                        value={itemMaxWears}
                        onChangeText={setItemMaxWears}
                        keyboardType="number-pad"
                        placeholder="2"
                        placeholderTextColor="#78716c"
                      />
                    </View>
                  </View>

                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                    onPress={() => setItemRainFriendly((prev) => !prev)}
                  >
                    <Text style={{ fontSize: 16 }}>{itemRainFriendly ? '☑️' : '⬜'}</Text>
                    <Text style={[styles.sectionSub, isDark && styles.subtextDark]}>
                      Rain Friendly (water-resistant)
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <TouchableOpacity
                style={[styles.confirmButton, { marginBottom: 16 }]}
                onPress={handleSaveMobileItem}
                disabled={isItemSaving}
              >
                {isItemSaving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.confirmButtonText}>
                    {editingItem ? 'Save Changes' : 'Save Clothing Item'}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ======================== MODAL: CREATE OUTFIT ======================== */}
      <Modal
        visible={isCreateOutfitVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsCreateOutfitVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, isDark && styles.cardDark]}>
            <View style={[styles.modalHeader, isDark && { borderBottomColor: '#292524' }]}>
              <Text style={[styles.modalTitle, isDark && styles.textDark]}>Create New Outfit</Text>
              <TouchableOpacity onPress={() => setIsCreateOutfitVisible(false)}>
                <Text style={styles.closeText}>Cancel</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ paddingVertical: 14 }} keyboardShouldPersistTaps="handled">
              <View style={styles.inputGroup}>
                <Text style={[styles.label, isDark && styles.subtextDark]}>Outfit Name *</Text>
                <TextInput
                  style={[styles.input, isDark && styles.searchInputDark]}
                  value={newOutfitName}
                  onChangeText={setNewOutfitName}
                  placeholder="e.g. Smart Casual Office"
                  placeholderTextColor="#78716c"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.label, isDark && styles.subtextDark]}>Occasion</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {Occasions.map((occ) => {
                    const active = newOutfitOccasion === occ;
                    return (
                      <TouchableOpacity
                        key={occ}
                        onPress={() => setNewOutfitOccasion(occ)}
                        style={[
                          styles.filterPill,
                          isDark && styles.filterPillDark,
                          active && styles.filterPillActive
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            isDark && styles.subtextDark,
                            active && styles.filterPillTextActive
                          ]}
                        >
                          {formatCategoryLabel(occ)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              <Text style={[styles.label, isDark && styles.subtextDark]}>
                Select Clothes ({selectedOutfitItemIds.length} selected)
              </Text>
              {allItems.length === 0 ? (
                <Text style={[styles.sectionSub, isDark && styles.subtextDark, { marginBottom: 14 }]}>
                  Add clothes in the Wardrobe tab first.
                </Text>
              ) : (
                <View style={styles.itemsGrid}>
                  {allItems.map((item) => {
                    const picked = selectedOutfitItemIds.includes(item.id);
                    return (
                      <TouchableOpacity
                        key={item.id}
                        onPress={() =>
                          setSelectedOutfitItemIds((prev) =>
                            prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
                          )
                        }
                        style={[
                          styles.itemBox,
                          isDark && styles.itemBoxDark,
                          picked && { borderColor: '#d97706', borderWidth: 2 }
                        ]}
                      >
                        {item.thumbnailUrl || item.imageUrl ? (
                          <Image
                            source={{ uri: `${cleanBase}${item.thumbnailUrl || item.imageUrl}` }}
                            style={{ width: 56, height: 56, marginBottom: 4 }}
                            resizeMode="contain"
                          />
                        ) : (
                          <View style={[styles.miniItemPlaceholder, isDark && styles.itemPlaceholderDark]}>
                            <Text style={[styles.placeholderText, isDark && styles.subtextDark]}>
                              {formatCategoryLabel(item.category).slice(0, 4)}
                            </Text>
                          </View>
                        )}
                        <Text style={[styles.itemName, isDark && styles.textDark]} numberOfLines={1}>
                          {picked ? '✓ ' : ''}{item.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              <TouchableOpacity
                style={[styles.confirmButton, { marginBottom: 16 }]}
                onPress={handleSaveMobileOutfit}
                disabled={isOutfitSaving}
              >
                {isOutfitSaving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.confirmButtonText}>Save Outfit</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ======================== MODAL: FULLSCREEN IMAGE LIGHTBOX ======================== */}
      <Modal
        visible={lightboxImage !== null}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setLightboxImage(null)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setLightboxImage(null)}
          style={styles.lightboxOverlay}
        >
          <TouchableOpacity
            onPress={() => setLightboxImage(null)}
            style={styles.lightboxCloseBtn}
          >
            <Text style={styles.lightboxCloseText}>✕ Close</Text>
          </TouchableOpacity>
          {lightboxImage && (
            <View style={styles.lightboxContent}>
              <Image
                source={{ uri: lightboxImage.uri }}
                style={styles.lightboxImg}
                resizeMode="contain"
              />
              <Text style={styles.lightboxTitle}>{lightboxImage.title}</Text>
            </View>
          )}
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fafaf9'
  },
  loginCard: {
    padding: 24,
    margin: 20,
    backgroundColor: '#fff',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#e7e5e4',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3
  },
  brandTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    fontFamily: 'serif',
    color: '#1c1917',
    textAlign: 'center'
  },
  brandSubtitle: {
    fontSize: 13,
    color: '#78716c',
    textAlign: 'center',
    marginBottom: 20
  },
  inputGroup: {
    marginBottom: 14
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#44403c',
    marginBottom: 6
  },
  input: {
    backgroundColor: '#f5f5f4',
    borderWidth: 1,
    borderColor: '#e7e5e4',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#1c1917'
  },
  primaryButton: {
    backgroundColor: '#1c1917',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10
  },
  primaryButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e7e5e4'
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    fontFamily: 'serif',
    color: '#1c1917'
  },
  headerDate: {
    fontSize: 12,
    color: '#78716c',
    fontWeight: '500'
  },
  weatherBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    alignItems: 'flex-end',
    borderWidth: 1,
    borderColor: '#fde68a',
    maxWidth: 120
  },
  weatherTemp: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#92400e'
  },
  weatherDesc: {
    fontSize: 10,
    color: '#b45309'
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28
  },
  outfitCard: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e7e5e4',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2
  },
  outfitHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8
  },
  slotBadge: {
    backgroundColor: '#f5f5f4',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e7e5e4'
  },
  slotBadgeDark: {
    backgroundColor: '#292524',
    borderColor: '#3b3533'
  },
  slotBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#44403c',
    textTransform: 'uppercase'
  },
  occasionBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12
  },
  occasionText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#92400e',
    textTransform: 'uppercase'
  },
  eventTagBadge: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bfdbfe'
  },
  eventTagText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#1d4ed8'
  },
  wornBadge: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#a7f3d0'
  },
  wornBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#047857'
  },
  dirtyBadge: {
    backgroundColor: '#fef2f2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fecaca'
  },
  dirtyBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#dc2626'
  },
  removeSlotBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8
  },
  removeSlotText: {
    fontSize: 14,
    color: '#ef4444',
    fontWeight: 'bold'
  },
  outfitName: {
    fontSize: 22,
    fontWeight: 'bold',
    fontFamily: 'serif',
    color: '#1c1917',
    marginBottom: 16
  },
  outfitListName: {
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: 'serif',
    color: '#1c1917',
    marginBottom: 2
  },
  itemsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16
  },
  itemBox: {
    width: '48%',
    backgroundColor: '#f5f5f4',
    borderRadius: 16,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e7e5e4'
  },
  itemCardTopRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6
  },
  itemCategoryTag: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#78716c'
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  itemImage: {
    width: 80,
    height: 80,
    marginBottom: 6
  },
  itemPlaceholder: {
    width: 80,
    height: 80,
    backgroundColor: '#e7e5e4',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6
  },
  itemPlaceholderDark: {
    backgroundColor: '#3b3533'
  },
  placeholderText: {
    fontSize: 10,
    color: '#78716c',
    textTransform: 'capitalize'
  },
  itemName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1c1917',
    textAlign: 'center'
  },
  itemBrand: {
    fontSize: 11,
    color: '#78716c',
    textAlign: 'center'
  },
  itemWears: {
    fontSize: 11,
    color: '#78716c',
    marginTop: 2
  },
  cpwText: {
    fontSize: 10,
    color: '#b45309',
    fontWeight: '600',
    marginTop: 2
  },
  actionsRow: {
    gap: 10
  },
  confirmButton: {
    backgroundColor: '#059669',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#059669',
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: 'bold'
  },
  confirmedBox: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center'
  },
  confirmedText: {
    color: '#065f46',
    fontWeight: 'bold',
    fontSize: 14
  },
  swapButton: {
    backgroundColor: '#f5f5f4',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e7e5e4'
  },
  swapButtonText: {
    color: '#44403c',
    fontSize: 13,
    fontWeight: '600'
  },
  addEventCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#d6d3d1',
    alignItems: 'center'
  },
  addEventCardDark: {
    backgroundColor: '#1c1917',
    borderColor: '#44403c'
  },
  addEventTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1c1917'
  },
  addEventSub: {
    fontSize: 11,
    color: '#78716c',
    marginTop: 3,
    textAlign: 'center'
  },
  emptyCard: {
    padding: 30,
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e7e5e4'
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: 'serif',
    color: '#1c1917',
    marginBottom: 4
  },
  emptyText: {
    color: '#78716c',
    fontSize: 13,
    textAlign: 'center'
  },
  refreshButton: {
    padding: 10,
    alignItems: 'center'
  },
  refreshText: {
    color: '#78716c',
    fontSize: 12,
    fontWeight: '500'
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    fontFamily: 'serif',
    color: '#1c1917'
  },
  sectionSub: {
    fontSize: 12,
    color: '#78716c'
  },
  smallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#f5f5f4',
    borderWidth: 1,
    borderColor: '#e7e5e4'
  },
  smallBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#44403c'
  },
  searchInput: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e7e5e4',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
    color: '#1c1917'
  },
  searchInputDark: {
    backgroundColor: '#1c1917',
    borderColor: '#292524',
    color: '#fafaf9'
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e7e5e4'
  },
  filterPillDark: {
    backgroundColor: '#1c1917',
    borderColor: '#292524'
  },
  filterPillActive: {
    backgroundColor: '#d97706',
    borderColor: '#d97706'
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#57534e'
  },
  filterPillTextActive: {
    color: '#fff'
  },
  miniItemCard: {
    width: 72,
    backgroundColor: '#f5f5f4',
    borderRadius: 12,
    padding: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e7e5e4'
  },
  miniItemImage: {
    width: 48,
    height: 48,
    marginBottom: 4
  },
  miniItemPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#e7e5e4',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4
  },
  miniItemName: {
    fontSize: 10,
    fontWeight: '600',
    color: '#1c1917',
    textAlign: 'center'
  },
  washAllBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12
  },
  washAllBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold'
  },
  laundryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e7e5e4',
    gap: 10
  },
  laundryThumb: {
    width: 48,
    height: 48,
    borderRadius: 10
  },
  laundryThumbPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#e7e5e4',
    alignItems: 'center',
    justifyContent: 'center'
  },
  laundryItemName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1c1917'
  },
  washBtn: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fde68a'
  },
  washBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#92400e'
  },
  detailStatsRow: {
    flexDirection: 'row',
    backgroundColor: '#f5f5f4',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e7e5e4'
  },
  detailStatLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#78716c'
  },
  detailStatValue: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1c1917',
    marginTop: 2,
    textTransform: 'capitalize'
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e7e5e4',
    paddingVertical: 8,
    paddingHorizontal: 6
  },
  tabBarDark: {
    backgroundColor: '#1c1917',
    borderTopColor: '#292524'
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#78716c'
  },
  tabLabelActive: {
    color: '#d97706',
    fontWeight: 'bold'
  },
  tabBadge: {
    position: 'absolute',
    top: -4,
    right: -10,
    backgroundColor: '#ef4444',
    borderRadius: 10,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center'
  },
  tabBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: 'bold'
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end'
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '80%'
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f5f5f4'
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: 'serif',
    color: '#1c1917',
    flex: 1,
    marginRight: 10
  },
  closeText: {
    color: '#78716c',
    fontSize: 14,
    fontWeight: '600'
  },
  modalList: {
    paddingVertical: 10
  },
  modalOutfitItem: {
    padding: 14,
    backgroundColor: '#f5f5f4',
    borderRadius: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e7e5e4'
  },
  modalOutfitOccasion: {
    fontSize: 10,
    color: '#b45309',
    fontWeight: 'bold'
  },
  modalOutfitName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1c1917',
    marginTop: 2
  },
  modalOutfitSub: {
    fontSize: 12,
    color: '#78716c',
    marginTop: 2
  },
  headerDark: {
    backgroundColor: '#1c1917',
    borderBottomColor: '#292524'
  },
  cardDark: {
    backgroundColor: '#1c1917',
    borderColor: '#292524'
  },
  itemBoxDark: {
    backgroundColor: '#292524',
    borderColor: '#3b3533'
  },
  textDark: {
    color: '#fafaf9'
  },
  subtextDark: {
    color: '#a8a29e'
  },
  containerDark: {
    backgroundColor: '#0c0a09'
  },
  toggleBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#f5f5f4',
    borderWidth: 1,
    borderColor: '#e7e5e4'
  },
  toggleBtnDark: {
    backgroundColor: '#292524',
    borderColor: '#3b3533'
  },
  toggleBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#1c1917'
  },
  toggleBtnTextDark: {
    color: '#fafaf9'
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6
  },
  inlineLink: {
    fontSize: 12,
    fontWeight: '600',
    color: '#b45309'
  },
  secondaryLinkBtn: {
    marginTop: 12,
    alignItems: 'center'
  },
  secondaryLinkText: {
    fontSize: 12,
    color: '#78716c',
    fontWeight: '500'
  },
  authFooter: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#f5f5f4',
    alignItems: 'center'
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14
  },
  errorBannerText: {
    color: '#b91c1c',
    fontSize: 12,
    lineHeight: 17
  },
  noticeBanner: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14
  },
  noticeBannerText: {
    color: '#065f46',
    fontSize: 12,
    lineHeight: 17
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fffbeb',
    borderBottomWidth: 1,
    borderBottomColor: '#fde68a',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 10
  },
  offlineBannerDark: {
    backgroundColor: '#292012',
    borderBottomColor: '#78350f'
  },
  offlineBannerTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#92400e'
  },
  offlineBannerSub: {
    fontSize: 11,
    color: '#b45309',
    marginTop: 1
  },
  offlineRetryBtn: {
    backgroundColor: '#d97706',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10
  },
  offlineRetryText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 'bold'
  },
  upcomingSectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: 'serif',
    color: '#1c1917'
  },
  upcomingCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e7e5e4'
  },
  upcomingHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6
  },
  upcomingDateLabel: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#1c1917'
  },
  upcomingDateSub: {
    fontSize: 11,
    color: '#78716c'
  },
  upcomingOutfitName: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'serif',
    color: '#1c1917'
  },
  upcomingThumbChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f4',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#e7e5e4',
    gap: 6,
    maxWidth: 130
  },
  upcomingThumbImg: {
    width: 22,
    height: 22,
    borderRadius: 4
  },
  upcomingThumbText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#44403c',
    flexShrink: 1
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  settingsLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1c1917'
  },
  settingsDivider: {
    height: 1,
    backgroundColor: '#f5f5f4'
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: '#f5f5f4',
    borderRadius: 12,
    padding: 3,
    borderWidth: 1,
    borderColor: '#e7e5e4'
  },
  segmentedBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9
  },
  segmentedBtnActive: {
    backgroundColor: '#d97706'
  },
  segmentedText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#57534e'
  },
  segmentedTextActive: {
    color: '#fff'
  },
  lightboxOverlay: {
    flex: 1,
    backgroundColor: 'rgba(12, 10, 9, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  lightboxCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    zIndex: 10
  },
  lightboxCloseText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: 'bold'
  },
  lightboxContent: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center'
  },
  lightboxImg: {
    width: '100%',
    height: 440,
    borderRadius: 16
  },
  lightboxTitle: {
    color: '#fafaf9',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 14,
    textAlign: 'center'
  },
  sampleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10
  },
  stepCard: {
    backgroundColor: '#f5f5f4',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e7e5e4',
    gap: 2
  },
  addHeaderBtn: {
    backgroundColor: '#1c1917',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12
  },
  addHeaderBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold'
  }
});
