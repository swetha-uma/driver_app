import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'driver_app_session_v1'; // KAN-27 | Driver App Module Requirement | Created by Swetha on 18 Nov 2026 | Trip, schedule, van attendance, BLE gateway, and driver home.

/**
 * Keep the verified driver session on the phone so OTP is only asked
 * on first login and again after logout.
 */
// Why: Driver/Teacher sessions carry `token`; Owner sessions carry `ownerToken` instead
// (no `token` field at all) — either one counts as "has a session worth keeping".
function hasSessionToken(verifiedPage) {
  return Boolean(verifiedPage?.token || verifiedPage?.ownerToken);
}

export async function loadDriverSession() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.phone || !hasSessionToken(parsed?.verifiedPage)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function saveDriverSession(phone, verifiedPage) {
  if (!phone || !hasSessionToken(verifiedPage)) return;
  await AsyncStorage.setItem(KEY, JSON.stringify({ phone, verifiedPage }));
}

export async function clearDriverSession() {
  await AsyncStorage.removeItem(KEY);
}
