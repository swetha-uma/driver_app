import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import BottomTabBar from '../../../components/layout/BottomTabBar';
import { registerOwnerFcmToken } from '../push/registerOwnerFcmToken';
import OwnerHomeScreen from '../home/OwnerHomeScreen';
import LeaveLateApprovalScreen from '../leaveLate/LeaveLateApprovalScreen';
import SalaryAdvanceApprovalScreen from '../salaryAdvance/SalaryAdvanceApprovalScreen';
import ScholarshipApprovalScreen from '../scholarship/ScholarshipApprovalScreen';
import OwnerNoticesScreen from '../notices/OwnerNoticesScreen';
import OwnerMoreScreen from '../more/OwnerMoreScreen';
import { colors } from '../../../theme/colors';
import styles from '../../../navigation/MainNavigator.styles';
import useBackToHomeThenExit from '../../../navigation/useBackToHomeThenExit';
import { fetchOwnerNotificationInbox } from '../api/ownerApi';

const OWNER_TABS = [
  { id: 'home', label: 'Home' },
  { id: 'leave', label: 'Leave/Late' },
  { id: 'salary', label: 'Salary' },
  { id: 'scholarship', label: 'Scholarship' },
  { id: 'notice', label: 'Notices' },
  { id: 'more', label: 'Settings' },
];

/** Owner shell: Leave/Late, Salary & Advance, Scholarship, Notices, More. */
export default function OwnerNavigator({
  ownerToken,
  ownerName,
  phone,
  onLogout,
  deepLinkTarget,
  onDeepLinkConsumed,
}) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('home');
  const [unreadCount, setUnreadCount] = useState(0);
  const [pushTarget, setPushTarget] = useState(null);

  const loadUnreadCount = useCallback(async () => {
    if (!ownerToken) return;
    try {
      const inbox = await fetchOwnerNotificationInbox(ownerToken);
      const unread = (Array.isArray(inbox) ? inbox : [])
        .filter((row) => String(row.status || '').toUpperCase() !== 'READ').length;
      setUnreadCount(unread);
    } catch {
      // Keep the app usable if the inbox endpoint is temporarily unavailable.
    }
  }, [ownerToken]);

  // Why: push-tap navigation only — no auto popup here (owned by AppNavigator's
  // single push-response listener so there is exactly one navigation per tap).
  useEffect(() => {
    if (!deepLinkTarget) return;
    if (deepLinkTarget.tab) setTab(deepLinkTarget.tab);
    if (deepLinkTarget.requestId) setPushTarget(deepLinkTarget);
    void loadUnreadCount();
    onDeepLinkConsumed?.();
  }, [deepLinkTarget, onDeepLinkConsumed, loadUnreadCount]);

  useEffect(() => {
    registerOwnerFcmToken(ownerToken).catch(() => undefined);
    // The load function synchronizes the Notices badge with backend read status.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadUnreadCount();
    const receivedSub = Notifications.addNotificationReceivedListener(() => {
      void loadUnreadCount();
    });
    const stateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadUnreadCount();
    });
    return () => {
      receivedSub.remove();
      stateSub.remove();
    };
  }, [ownerToken, loadUnreadCount]);

  const handlePushTargetHandled = useCallback(() => setPushTarget(null), []);

  // Why: Back goes to Home first from any tab, and only exits (after a confirm
  // toast) once already on Home.
  useBackToHomeThenExit({
    isHome: () => tab === 'home',
    goHome: () => setTab('home'),
  });

  return (
    <View style={styles.fill}>
      <StatusBar style="dark" translucent={false} backgroundColor={colors.canvas} />
      <View style={[styles.column, { paddingTop: insets.top }]}>
        <View style={styles.body}>
          {tab === 'home' ? (
            <OwnerHomeScreen ownerToken={ownerToken} ownerName={ownerName} onNavigateTab={setTab} />
          ) : null}
          {tab === 'leave' ? (
            <LeaveLateApprovalScreen ownerToken={ownerToken} ownerName={ownerName} pushTarget={pushTarget} onPushTargetHandled={handlePushTargetHandled} />
          ) : null}
          {tab === 'salary' ? (
            <SalaryAdvanceApprovalScreen ownerToken={ownerToken} ownerName={ownerName} pushTarget={pushTarget} onPushTargetHandled={handlePushTargetHandled} />
          ) : null}
          {tab === 'scholarship' ? (
            <ScholarshipApprovalScreen ownerToken={ownerToken} ownerName={ownerName} pushTarget={pushTarget} onPushTargetHandled={handlePushTargetHandled} />
          ) : null}
          {tab === 'notice' ? (
            <OwnerNoticesScreen ownerToken={ownerToken} ownerName={ownerName} onUnreadCountChange={setUnreadCount} />
          ) : null}
          {tab === 'more' ? (
            <OwnerMoreScreen ownerToken={ownerToken} ownerName={ownerName} phone={phone} onLogout={onLogout} />
          ) : null}
        </View>
        <BottomTabBar
          tabs={OWNER_TABS}
          activeTab={tab}
          onChange={setTab}
          bottomInset={insets.bottom}
          tabsLocked={false}
          unreadTabs={{ notice: unreadCount > 0 }}
          unreadCounts={{ notice: unreadCount }}
        />
      </View>
    </View>
  );
}
