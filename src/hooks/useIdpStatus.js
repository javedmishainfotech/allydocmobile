import { useAuth } from './useAuth';

/** Single shared source of truth for idpStatus: Redux's `profile.idpStatus`, kept live by every
 * writer (IdentityProofingContext's updateIdpStatus, DoctorDashboardPage's boot check) dispatching
 * `profileUpdated` the moment it changes - no more per-screen AsyncStorage polling. Lower-cased;
 * '' if unknown. */
export function useIdpStatus() {
  const { profile } = useAuth();
  return profile?.idpStatus ? String(profile.idpStatus).toLowerCase() : '';
}
