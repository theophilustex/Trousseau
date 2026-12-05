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
  StatusBar
} from 'react-native';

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
  thumbnailUrl?: string;
  imageUrl?: string;
  wearsSinceWash: number;
  maxWearsBeforeWash: number;
  status: string;
}

interface Outfit {
  id: string;
  name: string;
  occasion: string;
  items?: ClothingItem[];
  itemIds: string[];
}

import * as SecureStore from 'expo-secure-store';
import { formatTemp, type TemperatureUnit } from '@trousseau/shared';

type MobileAuthMode = 'login' | 'register' | 'reset';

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

  // User preferences
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [tempUnit, setTempUnit] = useState<TemperatureUnit>('C');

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

  // Daily State
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [todayOutfit, setTodayOutfit] = useState<Outfit | null>(null);
  const [todayLogId, setTodayLogId] = useState<string | null>(null);
  const [isWornToday, setIsWornToday] = useState(false);
  const [allOutfits, setAllOutfits] = useState<Outfit[]>([]);

  // Swap modal
  const [isSwapModalVisible, setIsSwapModalVisible] = useState(false);

  // Auto-restore session from device storage on launch
  useEffect(() => {
    (async () => {
      try {
        const savedUrl = await SecureStore.getItemAsync('trousseau_server_url');
        if (savedUrl) setServerUrl(savedUrl);
        const savedToken = await SecureStore.getItemAsync('trousseau_token');
        if (savedToken && savedUrl) {
          setToken(savedToken);
          setIsConnected(true);
          await loadDashboardData(savedToken, savedUrl);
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
    } catch {
      // ignore
    }
    setToken('');
    setIsConnected(false);
  };

  const loadDashboardData = async (authToken?: string, serverUrlOverride?: string) => {
    setIsLoading(true);
    try {
      const activeToken = authToken || token;
      const activeUrl = serverUrlOverride || serverUrl;

      // 1. Fetch weather
      const weatherRes = await apiRequest('/api/weather/current', {}, activeToken, activeUrl).catch(() => ({
        forecast: {
          tempCurrentC: 21,
          tempHighC: 24,
          tempLowC: 17,
          description: 'Mild & pleasant',
          isRaining: false
        }
      }));
      setWeather(weatherRes.forecast);

      // 2. Fetch today's plan
      const todayRes = await apiRequest('/api/wear-logs/today', {}, activeToken, activeUrl);
      setTodayLogId(todayRes.log?.id || null);
      setIsWornToday(todayRes.log?.status === 'worn');

      // 3. Fetch recommendations & all outfits
      const [recsRes, outfitsRes] = await Promise.all([
        apiRequest('/api/recommendations', {}, activeToken, activeUrl),
        apiRequest('/api/outfits', {}, activeToken, activeUrl)
      ]);

      setAllOutfits(outfitsRes.outfits || []);

      if (todayRes.log?.outfitId) {
        const planned = outfitsRes.outfits.find((o: Outfit) => o.id === todayRes.log.outfitId);
        setTodayOutfit(planned || recsRes.recommendations?.[0]?.outfit || null);
      } else {
        setTodayOutfit(recsRes.recommendations?.[0]?.outfit || outfitsRes.outfits?.[0] || null);
      }
    } catch (err: any) {
      Alert.alert('Data Error', err.message || 'Failed to load today data');
    } finally {
      setIsLoading(false);
    }
  };

  // Crucial 1-tap wear confirmation
  const handleConfirmWorn = async () => {
    if (!todayOutfit) return;

    setIsLoading(true);
    try {
      let logId = todayLogId;
      if (!logId) {
        // Create today's log if not exists
        const createRes = await apiRequest('/api/wear-logs', {
          method: 'POST',
          body: JSON.stringify({
            outfitId: todayOutfit.id,
            itemIds: todayOutfit.itemIds,
            date: new Date().toISOString().split('T')[0],
            status: 'worn'
          })
        });
        logId = createRes.log.id;
        setTodayLogId(logId);
      } else {
        await apiRequest(`/api/wear-logs/${logId}/confirm`, {
          method: 'POST',
          body: JSON.stringify({
            status: 'worn'
          })
        });
      }

      setIsWornToday(true);
      Alert.alert('Wear Confirmed!', "Your wear count has been updated and laundry thresholds recalculated.");
      await loadDashboardData();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to confirm wear');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwapOutfit = async (newOutfit: Outfit) => {
    setIsLoading(true);
    try {
      if (todayLogId) {
        await apiRequest(`/api/wear-logs/${todayLogId}/confirm`, {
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

      setTodayOutfit(newOutfit);
      setIsWornToday(true);
      setIsSwapModalVisible(false);
      Alert.alert('Swapped & Confirmed!', `Switched to "${newOutfit.name}". Wear logged successfully.`);
      await loadDashboardData();
    } catch (err: any) {
      Alert.alert('Swap Error', err.message || 'Failed to swap outfit');
    } finally {
      setIsLoading(false);
    }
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

  return (
    <SafeAreaView style={[styles.container, isDark && styles.containerDark]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* Header */}
      <View style={[styles.header, isDark && styles.headerDark]}>
        <View>
          <Text style={[styles.headerTitle, isDark && styles.textDark]}>Trousseau</Text>
          <Text style={[styles.headerDate, isDark && styles.subtextDark]}>
            {new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {/* Temperature unit switcher */}
          <TouchableOpacity
            style={[styles.toggleBtn, isDark && styles.toggleBtnDark]}
            onPress={() => setTempUnit((prev) => (prev === 'C' ? 'F' : 'C'))}
          >
            <Text style={[styles.toggleBtnText, isDark && styles.toggleBtnTextDark]}>°{tempUnit}</Text>
          </TouchableOpacity>

          {/* Theme switcher */}
          <TouchableOpacity
            style={[styles.toggleBtn, isDark && styles.toggleBtnDark]}
            onPress={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
          >
            <Text style={{ fontSize: 13 }}>{isDark ? '☀️' : '🌙'}</Text>
          </TouchableOpacity>

          {weather && (
            <View style={styles.weatherBadge}>
              <Text style={styles.weatherTemp}>{formatTemp(weather.tempCurrentC, tempUnit)}</Text>
              <Text style={styles.weatherDesc}>{weather.description}</Text>
            </View>
          )}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Main Outfit Card */}
        {todayOutfit ? (
          <View style={[styles.outfitCard, isDark && styles.cardDark]}>
            <View style={styles.outfitHeader}>
              <View style={styles.occasionBadge}>
                <Text style={styles.occasionText}>{todayOutfit.occasion}</Text>
              </View>
              {isWornToday && (
                <View style={styles.wornBadge}>
                  <Text style={styles.wornBadgeText}>✓ Worn Today</Text>
                </View>
              )}
            </View>

            <Text style={[styles.outfitName, isDark && styles.textDark]}>{todayOutfit.name}</Text>

            {/* Items Grid */}
            <View style={styles.itemsGrid}>
              {todayOutfit.items?.map((item) => (
                <View key={item.id} style={[styles.itemBox, isDark && styles.itemBoxDark]}>
                  {item.thumbnailUrl ? (
                    <Image
                      source={{ uri: `${cleanBase}${item.thumbnailUrl}` }}
                      style={styles.itemImage}
                      resizeMode="contain"
                    />
                  ) : (
                    <View style={styles.itemPlaceholder}>
                      <Text style={styles.placeholderText}>{item.category}</Text>
                    </View>
                  )}
                  <Text style={[styles.itemName, isDark && styles.textDark]} numberOfLines={1}>{item.name}</Text>
                  <Text style={[styles.itemWears, isDark && styles.subtextDark]}>
                    {item.wearsSinceWash}/{item.maxWearsBeforeWash} wears
                  </Text>
                </View>
              ))}
            </View>

            {/* Crucial 1-Tap Confirmation Buttons */}
            <View style={styles.actionsRow}>
              {!isWornToday ? (
                <TouchableOpacity
                  style={styles.confirmButton}
                  onPress={handleConfirmWorn}
                  disabled={isLoading}
                >
                  <Text style={styles.confirmButtonText}>✓ I Wore This Today</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.confirmedBox}>
                  <Text style={styles.confirmedText}>✓ Logged & Wear Count Updated</Text>
                </View>
              )}

              <TouchableOpacity
                style={[styles.swapButton, isDark && { backgroundColor: '#292524', borderColor: '#3b3533' }]}
                onPress={() => setIsSwapModalVisible(true)}
              >
                <Text style={[styles.swapButtonText, isDark && styles.textDark]}>Swap Outfit</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={[styles.emptyCard, isDark && styles.cardDark]}>
            <Text style={[styles.emptyText, isDark && styles.subtextDark]}>No outfit scheduled for today.</Text>
          </View>
        )}

        <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 12, marginTop: 10 }}>
          <TouchableOpacity
            style={styles.refreshButton}
            onPress={() => loadDashboardData()}
          >
            <Text style={[styles.refreshText, isDark && styles.subtextDark]}>↻ Sync</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.refreshButton}
            onPress={() => {
              setChangePwError(null);
              setCurrentPassword('');
              setNewPassword('');
              setConfirmNewPassword('');
              setIsChangePwVisible(true);
            }}
          >
            <Text style={[styles.refreshText, isDark && styles.subtextDark]}>🔑 Reset Password</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.refreshButton}
            onPress={() => {
              Alert.alert('Disconnect', 'Do you want to disconnect and switch servers?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Disconnect', style: 'destructive', onPress: handleLogout }
              ]);
            }}
          >
            <Text style={[styles.refreshText, { color: '#ef4444' }]}>🚪 Change Server</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Change Password Modal */}
      <Modal
        visible={isChangePwVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsChangePwVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Reset / Change Password</Text>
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
                <Text style={styles.label}>Current Password</Text>
                <TextInput
                  style={styles.input}
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  placeholder="Current password"
                  secureTextEntry
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>New Password (min 8 chars)</Text>
                <TextInput
                  style={styles.input}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="New password"
                  secureTextEntry
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Confirm New Password</Text>
                <TextInput
                  style={styles.input}
                  value={confirmNewPassword}
                  onChangeText={setConfirmNewPassword}
                  placeholder="Confirm new password"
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

      {/* Outfit Swapper Modal */}
      <Modal
        visible={isSwapModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsSwapModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Today's Outfit</Text>
              <TouchableOpacity onPress={() => setIsSwapModalVisible(false)}>
                <Text style={styles.closeText}>Close</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList}>
              {allOutfits.map((outfit) => (
                <TouchableOpacity
                  key={outfit.id}
                  style={styles.modalOutfitItem}
                  onPress={() => handleSwapOutfit(outfit)}
                >
                  <Text style={styles.modalOutfitOccasion}>{outfit.occasion.toUpperCase()}</Text>
                  <Text style={styles.modalOutfitName}>{outfit.name}</Text>
                  <Text style={styles.modalOutfitSub}>{outfit.items?.length || 0} items</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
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
    paddingHorizontal: 20,
    paddingVertical: 14,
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
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    alignItems: 'flex-end',
    borderWidth: 1,
    borderColor: '#fde68a'
  },
  weatherTemp: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#92400e'
  },
  weatherDesc: {
    fontSize: 10,
    color: '#b45309'
  },
  scrollContent: {
    padding: 16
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
  outfitName: {
    fontSize: 22,
    fontWeight: 'bold',
    fontFamily: 'serif',
    color: '#1c1917',
    marginBottom: 16
  },
  itemsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20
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
  itemWears: {
    fontSize: 11,
    color: '#78716c',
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
  emptyCard: {
    padding: 30,
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 20
  },
  emptyText: {
    color: '#78716c'
  },
  refreshButton: {
    padding: 16,
    alignItems: 'center'
  },
  refreshText: {
    color: '#78716c',
    fontSize: 12,
    fontWeight: '500'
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
    maxHeight: '75%'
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
    color: '#1c1917'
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
  }
});
