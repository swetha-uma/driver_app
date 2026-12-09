import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';

import BottomTabBar from '../../../components/layout/BottomTabBar';
import TeacherAttendanceScreen from '../attendance/TeacherAttendanceScreen';
import TeacherHomeScreen from '../home/TeacherHomeScreen';
import LateReasonScreen from '../lateReason/LateReasonScreen';
import LeaveDetailScreen from '../leaveDetail/LeaveDetailScreen';
import TeacherMoreScreen from '../more/TeacherMoreScreen';
import MyLeavesScreen from '../myLeaves/MyLeavesScreen';
import {
  fetchTeacherPendingNotificationAcks,
  fetchTeacherPendingNotificationSummary,
  fetchTeacherNotificationInbox,
  markTeacherNotificationPopupShown,
  markTeacherNotificationRead,
  remindTeacherNotificationLater,
} from '../api/teacherApi';
import NotificationActionDialog from '../../../components/common/NotificationActionDialog';
import TeacherPushRegistrar from '../push/TeacherPushRegistrar';
import {
  teacherAckTargetFromPendingRow,
  teacherPushTargetFromNotificationContent,
} from '../push/teacherPushDeepLink';
import RequestLeaveScreen from '../requestLeave/RequestLeaveScreen';
import { colors } from '../../../theme/colors';
import styles from '../../../navigation/MainNavigator.styles';
import useBackToHomeThenExit from '../../../navigation/useBackToHomeThenExit';

const LEAVE_TABS = [
  { id: 'home', label: 'Home' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'apply', label: 'Leave' },
  { id: 'notice', label: 'Notice' },
  { id: 'more', label: 'Settings' },
];

/** Leave-mode shell: Home / Attendance / Leave / Notice / More. */
export default function TeacherLeaveNavigator({ // KAN-28 | Teacher App Module Requirement | Created by Swetha on 18 Nov 2026 | Staff late reason, leave, push ack dialog, and payroll late/leave review.
  teacherToken,
  staffName,
  designation,
  joiningDate,
  employeeCode,
  phone,
  canTrip,
  onSwitchToTrip,
  onLogout,
  deepLinkTarget,
  onDeepLinkConsumed,
}) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('home');
  const [stack, setStack] = useState('main');
  const [leaveId, setLeaveId] = useState(null);
  const [lateAttendanceDate, setLateAttendanceDate] = useState(null);
  const [notificationQueue, setNotificationQueue] = useState([]);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const shownIdsRef = useRef(new Set());
  const pendingLoadVersionRef = useRef(0);
  const loadPendingNotifications = useCallback(async () => {
    if (!teacherToken) return;
    const version = ++pendingLoadVersionRef.current;
    // Why: these three calls must not be all-or-nothing — if /inbox or /summary hiccups,
    // the popup (driven only by /pending-ack) must still show. Promise.all previously
    // threw away a successful pending-ack fetch whenever either of the other two failed.
    const [ackResult, countResult, inboxResult] = await Promise.allSettled([
      fetchTeacherPendingNotificationAcks(teacherToken),
      fetchTeacherPendingNotificationSummary(teacherToken),
      fetchTeacherNotificationInbox(teacherToken),
    ]);
    if (version !== pendingLoadVersionRef.current) return;
    if (ackResult.status === 'rejected') {
      console.warn('[teacher-notifications] pending-ack fetch failed', ackResult.reason);
    }
    if (countResult.status === 'fulfilled') {
      setUnreadCount(Number(countResult.value) || 0);
    } else {
      console.warn('[teacher-notifications] summary fetch failed', countResult.reason);
    }
    const rows = ackResult.status === 'fulfilled' ? ackResult.value : null;
    const inbox = inboxResult.status === 'fulfilled' ? inboxResult.value : null;
    if (inboxResult.status === 'rejected') {
      console.warn('[teacher-notifications] inbox fetch failed', inboxResult.reason);
    }
    if (rows == null) return;
    const incoming = (Array.isArray(rows) ? rows : []).map(teacherAckTargetFromPendingRow).filter(Boolean);
    // Why: when the inbox call itself failed, we cannot tell whether the currently-shown
    // popup is still unread — keep it visible rather than guessing it was resolved.
    const unreadIds = inbox == null
      ? null
      : new Set((Array.isArray(inbox) ? inbox : [])
          .filter((row) => !['READ', 'STOPPED'].includes(String(row.status || '').toUpperCase()))
          .map((row) => String(row.notificationId)));
    setNotificationQueue((current) => {
      const active = current[0];
      const byId = new Map();
      if (active && (unreadIds === null || unreadIds.has(String(active.notificationId)))) {
        byId.set(String(active.notificationId), active);
      }
      incoming.forEach((item) => byId.set(String(item.notificationId), item));
      return [...byId.values()].sort((a, b) => Number(a.notificationId) - Number(b.notificationId));
    });
  }, [teacherToken]);

  // Why: FCM tap — show the same server-backed ack popup as app-open; otherwise open Late/Notice
  useEffect(() => {
    if (!deepLinkTarget) return;
    const target =
      typeof deepLinkTarget === 'string'
        ? { screen: deepLinkTarget, actionRequired: false }
        : deepLinkTarget;

    if (target.notificationSummary || target.actionRequired || target.notificationId) {
      // Reconcile the tapped push with the persisted notification queue.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void loadPendingNotifications();
      onDeepLinkConsumed?.();
      return;
    }

    if (target.screen === 'lateReason') {
      setLateAttendanceDate(null);
      setStack('lateReason');
    } else if (target.screen === 'notice') {
      setTab('notice');
      setStack('main');
    }
    onDeepLinkConsumed?.();
  }, [deepLinkTarget, onDeepLinkConsumed, loadPendingNotifications]);

  const activeNotification = notificationQueue[0] || null;

  const markNotificationAsRead = useCallback(async () => {
    // Why: Mark as read applies to every notification the popup is currently showing —
    // just the one for a single-notification popup, or all of them for the "You have N
    // notifications" count popup (count === notificationQueue.length in both cases).
    const targets = notificationQueue;
    if (!targets.length) return;
    setNotificationBusy(true);
    setNotificationError('');
    try {
      const results = await Promise.allSettled(
        targets.map((item) => markTeacherNotificationRead(teacherToken, item.notificationId)),
      );
      const markedIds = new Set(
        results
          .map((result, index) => (result.status === 'fulfilled' ? String(targets[index].notificationId) : null))
          .filter(Boolean),
      );
      setNotificationQueue((current) => current.filter((item) => !markedIds.has(String(item.notificationId))));
      setUnreadCount((current) => Math.max(0, current - markedIds.size));
      setTab('notice');
      setStack('main');
      if (markedIds.size < targets.length) {
        setNotificationError('Some notifications could not be marked as read');
      }
      void loadPendingNotifications();
    } catch (error) {
      setNotificationError(error?.message || 'Could not mark as read');
    } finally {
      setNotificationBusy(false);
    }
  }, [notificationQueue, loadPendingNotifications, teacherToken]);

  const remindNotificationLater = useCallback(async () => {
    // Why: Remind me later applies to every notification the popup is currently showing —
    // just the one for a single-notification popup, or all of them for the "You have N
    // notifications" count popup — same bulk rule as markNotificationAsRead.
    const targets = notificationQueue;
    if (!targets.length) return;
    setNotificationBusy(true);
    setNotificationError('');
    try {
      const results = await Promise.allSettled(
        targets.map((item) => remindTeacherNotificationLater(teacherToken, item.notificationId)),
      );
      const remindedIds = new Set(
        results
          .map((result, index) => (result.status === 'fulfilled' ? String(targets[index].notificationId) : null))
          .filter(Boolean),
      );
      setNotificationQueue((current) => current.filter((item) => !remindedIds.has(String(item.notificationId))));
      if (remindedIds.size < targets.length) {
        setNotificationError('Some reminders could not be scheduled');
      }
      void loadPendingNotifications();
    } catch (error) {
      setNotificationError(error?.message || 'Could not schedule the reminder');
    } finally {
      setNotificationBusy(false);
    }
  }, [notificationQueue, loadPendingNotifications, teacherToken]);

  useEffect(() => {
    const id = activeNotification?.notificationId;
    if (!id || shownIdsRef.current.has(String(id))) return;
    shownIdsRef.current.add(String(id));
    markTeacherNotificationPopupShown(teacherToken, id).catch(() => {
      shownIdsRef.current.delete(String(id));
    });
  }, [activeNotification?.notificationId, teacherToken]);

  useEffect(() => {
    if (!teacherToken) return undefined;
    // State is updated only after the API requests settle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadPendingNotifications();

    const appSub = AppState.addEventListener('change', (next) => {
      if (next === 'active') loadPendingNotifications();
    });
    // Why: reminder FCM while app is open — only if still PENDING on server
    const pushSub = Notifications.addNotificationReceivedListener((event) => {
      const target = teacherPushTargetFromNotificationContent(
        event?.request?.content,
      );
      if (target?.notificationId || target?.notificationSummary) {
        void loadPendingNotifications();
      }
    });

    return () => {
      pendingLoadVersionRef.current += 1;
      appSub.remove();
      pushSub.remove();
    };
  }, [teacherToken, loadPendingNotifications]);

  // Why: Android system Back must leave Late/Detail stack on first press
  useEffect(() => {
    if (stack !== 'lateReason' && stack !== 'leaveDetail') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStack('main');
      return true;
    });
    return () => sub.remove();
  }, [stack]);

  // Why: keep the app open until the current notification has an explicit choice.
  useEffect(() => {
    if (notificationQueue.length === 0) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [notificationQueue.length]);

  // Why: Back goes to Home first from any tab, and only exits (after a confirm
  // toast) once already on Home.
  useBackToHomeThenExit({
    active: stack === 'main' && notificationQueue.length === 0,
    isHome: () => tab === 'home',
    goHome: () => setTab('home'),
  });

  const navigation = {
    navigate: (name, params) => {
      if (name === 'RequestLeave') {
        setTab('apply');
        setStack('main');
      } else if (name === 'MyLeaves') {
        setTab('notice');
        setStack('main');
      } else if (name === 'MyAttendance') {
        setTab('attendance');
        setStack('main');
      } else if (name === 'LateReason') {
        setLateAttendanceDate(params?.attendanceDate || null);
        setStack('lateReason');
      } else if (name === 'LeaveDetail') {
        setLeaveId(params?.id);
        setStack('leaveDetail');
      }
    },
    goBack: () => {
      setLateAttendanceDate(null);
      setStack('main');
    },
  };

  return (
    <View style={styles.fill}>
      <StatusBar style="dark" translucent={false} backgroundColor={colors.canvas} />
      {/* Why: Notice late/leave pushes need teacher_app_device FCM token */}
      <TeacherPushRegistrar teacherToken={teacherToken} />
      <View style={[styles.column, { paddingTop: insets.top }]}>
        <View style={styles.body}>
          {stack === 'lateReason' ? (
            <LateReasonScreen
              teacherToken={teacherToken}
              staffName={staffName}
              designation={designation}
              attendanceDate={lateAttendanceDate}
              navigation={navigation}
              onBack={() => {
                setLateAttendanceDate(null);
                setStack('main');
              }}
              onSubmitted={() => {
                void loadPendingNotifications();
              }}
            />
          ) : null}
          {stack === 'leaveDetail' ? (
            <LeaveDetailScreen
              teacherToken={teacherToken}
              staffName={staffName}
              designation={designation}
              route={{ params: { id: leaveId } }}
              onBack={() => setStack('main')}
            />
          ) : null}
          {stack === 'main' && tab === 'home' ? (
            <TeacherHomeScreen
              teacherToken={teacherToken}
              onOpenMore={() => setTab('more')}
              unreadCount={unreadCount}
              navigation={navigation}
            />
          ) : null}
          {stack === 'main' && tab === 'attendance' ? (
            <TeacherAttendanceScreen
              teacherToken={teacherToken}
              staffName={staffName}
              designation={designation}
            />
          ) : null}
          {stack === 'main' && tab === 'apply' ? (
            <RequestLeaveScreen
              teacherToken={teacherToken}
              navigation={navigation}
              staffName={staffName}
              designation={designation}
            />
          ) : null}
          {stack === 'main' && tab === 'notice' ? (
            <MyLeavesScreen
              teacherToken={teacherToken}
              staffName={staffName}
              designation={designation}
              navigation={navigation}
              onUnreadCountChange={setUnreadCount}
            />
          ) : null}
          {stack === 'main' && tab === 'more' ? (
            <TeacherMoreScreen
              staffName={staffName}
              designation={designation}
              joiningDate={joiningDate}
              employeeCode={employeeCode}
              phone={phone}
              canTrip={canTrip}
              onSwitchToTrip={onSwitchToTrip}
              onLogout={onLogout}
            />
          ) : null}
        </View>
        {stack === 'main' ? (
          <BottomTabBar
            tabs={LEAVE_TABS}
            activeTab={tab}
            onChange={setTab}
            bottomInset={insets.bottom}
            tabsLocked={notificationQueue.length > 0}
            unreadTabs={{ notice: unreadCount > 0 }}
            unreadCounts={{ notice: unreadCount }}
          />
        ) : null}
      </View>
      <NotificationActionDialog
        key={activeNotification?.notificationId || 'no-notification'}
        visible={Boolean(activeNotification)}
        notification={activeNotification}
        queuePosition={1}
        queueLength={notificationQueue.length}
        busy={notificationBusy}
        error={notificationError}
        onMarkAsRead={() => void markNotificationAsRead()}
        onRemindLater={() => void remindNotificationLater()}
      />
    </View>
  );
}
