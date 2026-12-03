import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, BackHandler } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useAuth } from '../../hooks/useAuth';
import { useIdentityProofingApi } from '../../hooks/useIdentityProofingApi';
import { getItem } from '../../utils/storage';
import { toast } from '../../utils/toast';
import { IdpButton } from './IdpUi';
import { adTokens } from '../../theme/colors';

// Exact port of the countdown formatting in AllyDocReactAppLatest's IDPRestrictionModal
// (utils/Modals/Modals.jsx formatTime) - e.g. "11h 59m 34s".
function formatIdpTime(totalSeconds) {
  const pad = (num) => String(num).padStart(2, '0');
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
}

/**
 * Port of AllyDocReactApp's IDPRestrictionModal (utils/Modals/Modals.jsx), shown by the Doctor
 * Dashboard screen (web: DoctorDashboard/index.jsx's checkAndShowIdpModal) the moment idpStatus
 * is "not_started" - the clinician must request IDP initiation or log out to get past it.
 *
 * Registered as an ordinary pushed screen in RoleNavigator (see DoctorDashboardPage's
 * idpRestrictionOpen effect), not a React Native <Modal> - a Modal opens its own native Android
 * Dialog window, which does not inherit the app's edge-to-edge setup and left the system status
 * bar a blank white strip with no icons. A plain pushed screen shares the app's one window, so
 * the status bar behaves like on every other screen, and it naturally covers the tab bar too,
 * since RoleTabs is a sibling screen in the same stack, not something this one wraps.
 */
export default function IdpRestrictionScreen() {
  const insets = useSafeAreaInsets();
  const { logout } = useAuth();
  const { sendIdpInitiationEmail, checkRemainingEmailTime } = useIdentityProofingApi();

  // This screen must stay the only reachable thing until the doctor requests IDP initiation or
  // logs out - without this, Android's hardware back button would pop straight back to the
  // Dashboard underneath.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  const [canSendMail, setCanSendMail] = useState(true);
  const [isCheckingEmailTime, setIsCheckingEmailTime] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRequestSubmitted, setIsRequestSubmitted] = useState(false);
  const [error, setError] = useState(null);

  const checkTime = useCallback(async () => {
    const userId = await getItem('userId');
    if (!userId) return;
    setIsCheckingEmailTime(true);
    try {
      const result = await checkRemainingEmailTime(userId);
      if (result?.success && result?.data) {
        const { canSendMail: canSend, retryAfterSeconds } = result.data;
        setCanSendMail(canSend !== false);
        setRemainingSeconds(canSend === false ? Number(retryAfterSeconds) || 0 : 0);
      }
    } catch {
      // On error, allow the doctor to try - same fallback as web.
      setCanSendMail(true);
    } finally {
      setIsCheckingEmailTime(false);
    }
  }, [checkRemainingEmailTime]);

  useEffect(() => {
    checkTime();
  }, [checkTime]);

  // Countdown timer, same tick-down as web's effect.
  useEffect(() => {
    if (canSendMail || remainingSeconds <= 0) return undefined;
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setCanSendMail(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [canSendMail, remainingSeconds]);

  const isCooldownActive = !isCheckingEmailTime && !canSendMail && remainingSeconds > 0;
  const isConfirmationState = isRequestSubmitted && !isCooldownActive && remainingSeconds === 0;
  const isInitialState = !isRequestSubmitted && !isCooldownActive && canSendMail && !isCheckingEmailTime;

  const bodyText = isCooldownActive
    ? 'Your identity proofing initiation request has been acknowledged. You will be notified once the process is successfully started. If you do not receive a notification, you may submit another reminder request after the waiting period ends.'
    : isConfirmationState
      ? 'Your request to initiate identity proofing has been submitted.'
      : 'Your identity proofing (IDP) verification has not been started yet. You can submit a request to begin the process. Once it is initiated, you will be notified.';

  const handleRequest = async () => {
    const userId = await getItem('userId');
    if (!userId) {
      toast.error('User ID not found. Please login again.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await sendIdpInitiationEmail(userId);
      if (result?.success) {
        toast.success(result.message || 'You have successfully requested for initiation of IDP');
        setIsRequestSubmitted(true);
        setTimeout(checkTime, 10000);
      } else {
        const message = result?.message || '';
        const is12HourError = message.toLowerCase().includes('12 hour') || message.toLowerCase().includes('try after');
        toast.error(
          is12HourError
            ? 'Please try after 12 hours to request initiation of IDP'
            : message || 'Failed to send IDP initiation request. Please try again.',
        );
        setError('Request failed. Please try again.');
      }
    } catch {
      toast.error('Failed to send IDP initiation request. Please try again.');
      setError('Request failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 14, paddingBottom: insets.bottom + 16 }]}>
      {/* This screen is white - without an explicit dark style, the previous screen's icon
          color could still be the active one if it was light, leaving icons invisible here. */}
      <StatusBar style="dark" />
      <Toast />
      <Pressable style={styles.logout} onPress={logout}>
        <MaterialCommunityIcons name="lock-outline" size={15} color={adTokens.danger} />
        <Text style={styles.logoutText}>Logout</Text>
      </Pressable>

      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <MaterialCommunityIcons name="alert" size={26} color={adTokens.white} />
        </View>
        <Text style={styles.title}>Portal Access Restricted</Text>
        <Text style={styles.subtitle}>Identity proofing is required to access the prescriber portal.</Text>

        <View style={styles.bodyCard}>
          <Text style={styles.bodyText}>{isCheckingEmailTime ? 'Checking request status…' : bodyText}</Text>
        </View>

        {error && !isRequestSubmitted ? <Text style={styles.errorText}>{error}</Text> : null}

        {isInitialState ? (
          <IdpButton label="Request IDP Verification" variant="primary" loading={isSubmitting} onPress={handleRequest} style={styles.cta} flex />
        ) : null}

        {isConfirmationState ? (
          <View style={styles.confirmBox}>
            <Text style={styles.confirmTitle}>IDP Initiation Requested</Text>
            <Text style={styles.confirmText}>
              Your request has been received. Once your identity proofing is initiated, you will receive an email.
              Please log back in to complete the verification process.
            </Text>
          </View>
        ) : null}

        {isCooldownActive ? (
          <View style={styles.timerBox}>
            <Text style={styles.timerText}>{formatIdpTime(remainingSeconds)}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: adTokens.white, paddingHorizontal: 20 },
  logout: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: adTokens.danger,
    marginBottom: 12,
  },
  logoutText: { fontSize: 13, fontWeight: '700', color: adTokens.danger },

  content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: adTokens.danger,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 19, fontWeight: '800', color: adTokens.textPrimary, marginBottom: 6, textAlign: 'center' },
  subtitle: { fontSize: 13.5, color: adTokens.textSecondary, textAlign: 'center', marginBottom: 16, paddingHorizontal: 8 },

  bodyCard: {
    width: '100%',
    backgroundColor: adTokens.gray50,
    borderRadius: 12,
    padding: 16,
    marginBottom: 14,
    ...adTokens.cardShadow,
  },
  bodyText: { fontSize: 13.5, lineHeight: 20, color: adTokens.textPrimary, textAlign: 'center' },
  errorText: { fontSize: 12.5, color: adTokens.danger, textAlign: 'center', marginBottom: 12 },
  cta: { width: '100%' },

  confirmBox: { width: '100%', backgroundColor: '#cff4fc', borderRadius: 10, borderWidth: 1, borderColor: '#b6effb', padding: 14 },
  confirmTitle: { fontSize: 14, fontWeight: '700', color: '#055160', marginBottom: 6, textAlign: 'center' },
  confirmText: { fontSize: 13, lineHeight: 19, color: '#055160', textAlign: 'center' },

  timerBox: { alignItems: 'center', justifyContent: 'center', backgroundColor: adTokens.gray100, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 18, minWidth: 140 },
  timerText: { fontFamily: 'monospace', fontSize: 16, fontWeight: '700', color: '#856404' },
});
