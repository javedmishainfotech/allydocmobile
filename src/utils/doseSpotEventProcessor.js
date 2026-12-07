/**
 * Port of AllyDocReactApp's src/services/doseSpotEventProcessor.js - converts a raw DoseSpot
 * notification row (`{ message: eventType, payloadData: data, notificationSource, ... }`, same
 * shape mobile's /AllNotification already returns) into a friendly title + summary, same mapping
 * tables and sentence templates as web, so a DoseSpot-sourced notification (e.g. "ClinicianConfirmed")
 * reads the same on both platforms instead of showing the raw backend event-type string.
 */

const generateId = () => `ds-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const EVENT_TITLE_MAP = {
  ClinicianConfirmed: 'Clinician Confirmed',
  PrescriberNotificationCounts: 'Prescriber Notifications Updated',
  PrescriptionStatusUpdate: 'Prescription Updated',
  PrescriptionResult: 'Prescription Result',
  MedicationStatusUpdate: 'Medication Status Updated',
  ClinicianLockedOut: 'Clinician Locked Out',
  ClinicianIDPCompleteSuccess: 'Identity Verification Completed',
  ClinicianTfaActivateSuccess: 'Two-Factor Authentication Activated',
  ClinicianTfaDeactivateSuccess: 'Two-Factor Authentication Deactivated',
  ClinicianPINReset: 'PIN Reset',
  SelfReportedMedicationStatusUpdate: 'Self-Reported Medication Updated',
  PharmacyStatusUpdate: 'Patient Pharmacy Updated',
  PriorAuthorizationStatusUpdate: 'Prior Authorization Updated',
  PatientStatusUpdate: 'Patient Record Updated',
  AllergyStatusUpdate: 'Patient Allergy Updated',
  PharmacyTransfer: 'Pharmacy Transfer Completed',
};

const PRESCRIPTION_STATUS_MAP = {
  1: { label: 'Entered', phrase: 'was entered' },
  2: { label: 'Printed', phrase: 'was printed' },
  3: { label: 'Sending', phrase: 'is being sent to the pharmacy' },
  4: { label: 'eRx Sent', phrase: 'was electronically sent to the pharmacy' },
  6: { label: 'Error', phrase: 'failed due to an error' },
  7: { label: 'Deleted', phrase: 'was deleted' },
  8: { label: 'Requested', phrase: 'was requested by the pharmacy' },
  9: { label: 'Edited', phrase: 'was edited' },
  10: { label: 'EPCS Error', phrase: 'encountered an EPCS signing error' },
  11: { label: 'EPCS Signed', phrase: 'was signed via EPCS' },
  12: { label: 'Ready To Sign', phrase: 'is ready for clinician signature' },
  13: { label: 'Pharmacy Verified', phrase: 'was verified by the pharmacy' },
};

const MEDICATION_STATUS_MAP = {
  1: { label: 'Entered', phrase: 'entered' },
  3: { label: 'Discontinued', phrase: 'discontinued by the pharmacy' },
  4: { label: 'Deleted', phrase: 'deleted by the pharmacy' },
  5: { label: 'Completed', phrase: 'completed' },
  6: { label: 'Cancel Requested', phrase: 'cancellation was requested' },
  7: { label: 'Cancel Pending', phrase: 'is pending cancellation review by the pharmacy' },
  8: { label: 'Cancelled', phrase: 'cancelled by the pharmacy' },
  9: { label: 'Cancel Denied', phrase: 'cancel request was denied by the pharmacy' },
  11: { label: 'Fully Filled', phrase: 'fully filled by the pharmacy' },
  12: { label: 'Partially Filled', phrase: 'partially filled' },
  13: { label: 'Not Filled', phrase: 'could not be filled by the pharmacy' },
};

const humanizeEventType = (eventType) => {
  if (!eventType || typeof eventType !== 'string') return 'Pharmacy Notification';
  return eventType
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

export const getDoseSpotEventTitle = (eventType) => EVENT_TITLE_MAP[eventType] || humanizeEventType(eventType);

const isEmptyValue = (value) => value == null || value === '' || (Array.isArray(value) && value.length === 0);

const getValue = (data, keys) => {
  for (const key of keys) {
    if (!isEmptyValue(data?.[key])) return data[key];
  }
  return null;
};

const getId = (data, keys, fallback = 'unknown') => getValue(data, keys) ?? fallback;

const getPatientId = (data) => getValue(data, ['PatientId', 'patientId', 'DoseSpotPatientId', 'doseSpotPatientId']);

const getPatientDisplay = (data) => {
  const patientId = getPatientId(data);
  const firstName = getValue(data, ['PatientFirstName', 'patientFirstName', 'FirstName', 'firstName']);
  const lastName = getValue(data, ['PatientLastName', 'patientLastName', 'LastName', 'lastName']);
  const patientName = [firstName, lastName].filter(Boolean).join(' ').trim();

  if (patientName && !isEmptyValue(patientId)) return `${patientName} (#${patientId})`;
  if (patientName) return patientName;
  if (!isEmptyValue(patientId)) return `Patient #${patientId}`;
  return '';
};

const getEventTimestamp = (data) =>
  getValue(data, [
    'StatusDateTime', 'statusDateTime', 'DateTime', 'dateTime',
    'TransferDateTime', 'transferDateTime', 'LockoutDateTime', 'lockoutDateTime',
    'ClinicianIDPCompleteDate', 'clinicianIDPCompleteDate', 'clinicianIdpCompleteDate',
  ]);

const formatDateTime = (value, fallback = 'an unknown date') => {
  if (isEmptyValue(value)) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
};

const sentenceCase = (value) => {
  if (isEmptyValue(value)) return '';
  const text = String(value);
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
};

const normalizeStatusWord = (value) => (isEmptyValue(value) ? 'updated' : String(value).trim());

const getStatusMeta = (value, statusMap) => (isEmptyValue(value) ? null : statusMap?.[Number(value)] || PRESCRIPTION_STATUS_MAP[Number(value)] || null);

const getStatusLabel = (value, statusMap) => {
  const status = getStatusMeta(value, statusMap);
  if (status?.label) return status.label;
  return isEmptyValue(value) ? '' : 'Unknown Status';
};

const appendDetails = (message, details) => (isEmptyValue(details) ? message : `${message} Details: ${details}.`);
const appendDetailsToSuffix = (suffix, details) => (isEmptyValue(details) ? suffix : `${suffix} Details: ${details}.`);

const buildPrescriptionStatusMessage = (data) => {
  const prescriptionId = getId(data, ['PrescriptionId', 'prescriptionId']);
  const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
  const details = getValue(data, ['StatusDetails', 'statusDetails']);
  return appendDetails(`Prescription #${prescriptionId} on ${date}.`, details);
};

const buildPrescriptionResultMessage = (data) => {
  const prescriptionId = getId(data, ['PrescriptionId', 'prescriptionId']);
  const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
  const details = getValue(data, ['StatusDetails', 'statusDetails']);
  return appendDetails(`Prescription #${prescriptionId} on ${date}.`, details);
};

const buildMedicationStatusMessage = (data) => {
  const prescriptionId = getId(data, ['PrescriptionId', 'prescriptionId']);
  const date = getValue(data, ['StatusDateTime', 'statusDateTime']);
  const notes = getValue(data, ['StatusNotes', 'statusNotes']);
  const dateText = isEmptyValue(date) ? '' : ` on ${formatDateTime(date)}`;
  return appendDetails(`Prescription #${prescriptionId}${dateText}.`, notes ? `Notes: ${notes}` : null);
};

const buildDisplayMessage = (eventType, data) => {
  const builders = {
    ClinicianConfirmed: () => `Clinician #${getId(data, ['ClinicianId', 'clinicianId'])} has been successfully confirmed in DoseSpot.`,
    PrescriberNotificationCounts: () => {
      const total = data?.Total || data?.total || {};
      const pending = getValue(total, ['PendingPrescriptionCount', 'pendingPrescriptionCount']) ?? 0;
      const errors = getValue(total, ['TransmissionErrorCount', 'transmissionErrorCount']) ?? 0;
      const refills = getValue(total, ['RefillRequestCount', 'refillRequestCount']) ?? 0;
      const changes = getValue(total, ['ChangeRequestCount', 'changeRequestCount']) ?? 0;
      return `You currently have ${pending} pending prescriptions, ${errors} transmission error${Number(errors) === 1 ? '' : 's'}, ${refills} refill request${Number(refills) === 1 ? '' : 's'} and ${changes} change request${Number(changes) === 1 ? '' : 's'}.`;
    },
    PrescriptionStatusUpdate: () => buildPrescriptionStatusMessage(data),
    PrescriptionResult: () => buildPrescriptionResultMessage(data),
    MedicationStatusUpdate: () => buildMedicationStatusMessage(data),
    ClinicianLockedOut: () => {
      const clinicianId = getId(data, ['ClinicianId', 'clinicianId']);
      const date = formatDateTime(getValue(data, ['LockoutDateTime', 'lockoutDateTime']));
      const reason = getValue(data, ['ErrorDetails', 'errorDetails']);
      return appendDetails(`Clinician #${clinicianId} has been locked out on ${date}.`, reason ? `Reason: ${reason}` : null);
    },
    ClinicianIDPCompleteSuccess: () => {
      const clinicianId = getId(data, ['ClinicianId', 'clinicianId']);
      const date = formatDateTime(getValue(data, ['ClinicianIDPCompleteDate', 'clinicianIDPCompleteDate', 'clinicianIdpCompleteDate']));
      const type = getValue(data, ['IDPCompleteType', 'idpCompleteType']);
      return `Clinician #${clinicianId} successfully completed identity proofing${type ? ` using ${type}` : ''} on ${date}.`;
    },
    ClinicianTfaActivateSuccess: () => `Two-factor authentication has been successfully activated for clinician #${getId(data, ['ClinicianId', 'clinicianId'])}.`,
    ClinicianTfaDeactivateSuccess: () => `Two-factor authentication has been successfully deactivated for clinician #${getId(data, ['ClinicianId', 'clinicianId'])}.`,
    ClinicianPINReset: () => {
      const clinicianId = getId(data, ['ClinicianId', 'clinicianId']);
      const date = formatDateTime(getValue(data, ['DateTime', 'dateTime']));
      return `PIN has been reset for clinician #${clinicianId} on ${date}.`;
    },
    SelfReportedMedicationStatusUpdate: () => {
      const patientId = getId(data, ['PatientId', 'patientId']);
      const medicationId = getId(data, ['SelfReportedMedicationId', 'selfReportedMedicationId']);
      const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
      return `Patient #${patientId} self-reported medication #${medicationId} on ${date}.`;
    },
    PharmacyStatusUpdate: () => {
      const patientId = getId(data, ['PatientId', 'patientId']);
      const pharmacyId = getId(data, ['PharmacyId', 'pharmacyId']);
      const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
      return `Pharmacy #${pharmacyId} for patient #${patientId} on ${date}.`;
    },
    PriorAuthorizationStatusUpdate: () => {
      const caseId = getId(data, ['PriorAuthorizationCaseId', 'priorAuthorizationCaseId']);
      const prescriptionId = getId(data, ['PrescriptionId', 'prescriptionId']);
      const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
      return `Prior authorization case #${caseId} for prescription #${prescriptionId} on ${date}.`;
    },
    PatientStatusUpdate: () => {
      const patientId = getId(data, ['PatientId', 'patientId']);
      const source = getValue(data, ['SourceType', 'sourceType']);
      const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
      return `Patient #${patientId}${source ? ` from ${source}` : ''} on ${date}.`;
    },
    AllergyStatusUpdate: () => {
      const patientId = getId(data, ['PatientId', 'patientId']);
      const allergyId = getId(data, ['PatientAllergyId', 'patientAllergyId']);
      const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
      return `Allergy record #${allergyId} for patient #${patientId} on ${date}.`;
    },
    PharmacyTransfer: () => {
      const prescriptionId = getId(data, ['PrescriptionId', 'prescriptionId']);
      const originalPharmacyId = getValue(data, ['OriginalPharmacyId', 'originalPharmacyId']);
      const newPharmacyId = getValue(data, ['NewPharmacyId', 'newPharmacyId']);
      const hasChanged = getValue(data, ['HasPharmacyChanged', 'hasPharmacyChanged']);
      const date = formatDateTime(getValue(data, ['TransferDateTime', 'transferDateTime']));
      const notes = getValue(data, ['AdditionalNotes', 'additionalNotes']);

      if (hasChanged === false || String(hasChanged).toLowerCase() === 'false') {
        return appendDetails(`Prescription #${prescriptionId} completed the pharmacy selection workflow on ${date}. No pharmacy change was made.`, notes ? `Notes: ${notes}` : null);
      }
      return appendDetails(`Prescription #${prescriptionId} was transferred from pharmacy #${originalPharmacyId ?? 'unknown'} to pharmacy #${newPharmacyId ?? 'unknown'} on ${date}.`, notes ? `Notes: ${notes}` : null);
    },
  };

  return builders[eventType]?.() || 'A pharmacy notification has been received. Click to view details.';
};

export const getDoseSpotEventSummary = (data, eventType) => buildDisplayMessage(eventType, data);

const buildInlineStatusSummaryParts = (eventType, data) => {
  switch (eventType) {
    case 'PrescriptionStatusUpdate': {
      const prescriptionId = getId(data, ['PrescriptionId', 'prescriptionId']);
      const rawStatus = getValue(data, ['PrescriptionStatus', 'prescriptionStatus']);
      const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
      const details = getValue(data, ['StatusDetails', 'statusDetails']);
      const statusInfo = PRESCRIPTION_STATUS_MAP[rawStatus] || { label: String(rawStatus), phrase: 'was updated' };

      if (Number(rawStatus) === 12) {
        return {
          prefix: `Prescription #${prescriptionId} `,
          statusPhrase: statusInfo.phrase,
          statusLabel: statusInfo.label,
          suffix: appendDetailsToSuffix(` as of ${date}.`, details),
        };
      }
      return {
        prefix: `Prescription #${prescriptionId} `,
        statusPhrase: statusInfo.phrase,
        statusLabel: statusInfo.label,
        suffix: appendDetailsToSuffix(` on ${date}.`, details),
      };
    }
    case 'PrescriptionResult': {
      const prescriptionId = getId(data, ['PrescriptionId', 'prescriptionId']);
      const rawStatus = getValue(data, ['PrescriptionStatus', 'prescriptionStatus']);
      const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
      const details = getValue(data, ['StatusDetails', 'statusDetails']);
      const statusInfo = PRESCRIPTION_STATUS_MAP[rawStatus] || { label: String(rawStatus), phrase: 'was updated' };
      return {
        prefix: `Prescription #${prescriptionId} `,
        statusPhrase: statusInfo.phrase,
        statusLabel: statusInfo.label,
        suffix: appendDetailsToSuffix(` on ${date}.`, details),
      };
    }
    case 'MedicationStatusUpdate': {
      const prescriptionId = getId(data, ['PrescriptionId', 'prescriptionId']);
      const rawStatus = getValue(data, ['MedicationStatus', 'medicationStatus']);
      const date = getValue(data, ['StatusDateTime', 'statusDateTime']);
      const notes = getValue(data, ['StatusNotes', 'statusNotes']);
      const statusInfo = MEDICATION_STATUS_MAP[rawStatus] || { label: String(rawStatus), phrase: 'was updated' };
      const dateText = isEmptyValue(date) ? '' : ` on ${formatDateTime(date)}`;
      return {
        prefix: `Prescription #${prescriptionId} `,
        statusPhrase: statusInfo.phrase,
        statusLabel: statusInfo.label,
        suffix: appendDetailsToSuffix(`${dateText}.`, notes ? `Notes: ${notes}` : null),
      };
    }
    case 'SelfReportedMedicationStatusUpdate': {
      const patientId = getId(data, ['PatientId', 'patientId']);
      const medicationId = getId(data, ['SelfReportedMedicationId', 'selfReportedMedicationId']);
      const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
      return {
        prefix: `Patient #${patientId} self-reported medication #${medicationId} was `,
        statusLabel: sentenceCase(getValue(data, ['Status', 'status'])) || 'Updated',
        suffix: ` on ${date}.`,
      };
    }
    case 'PharmacyStatusUpdate': {
      const patientId = getId(data, ['PatientId', 'patientId']);
      const pharmacyId = getId(data, ['PharmacyId', 'pharmacyId']);
      const status = normalizeStatusWord(getValue(data, ['Status', 'status', 'PharmacyStatus', 'pharmacyStatus']));
      const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
      return {
        prefix: `Pharmacy #${pharmacyId} was `,
        statusLabel: sentenceCase(status),
        suffix: ` for patient #${patientId} on ${date}.`,
      };
    }
    case 'PriorAuthorizationStatusUpdate': {
      const caseId = getId(data, ['PriorAuthorizationCaseId', 'priorAuthorizationCaseId']);
      const prescriptionId = getId(data, ['PrescriptionId', 'prescriptionId']);
      const status = sentenceCase(getValue(data, ['PriorAuthorizationCaseStatus', 'priorAuthorizationCaseStatus']));
      const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
      return {
        prefix: `Prior authorization case #${caseId} for prescription #${prescriptionId} was marked as `,
        statusLabel: status || 'Updated',
        suffix: ` on ${date}.`,
      };
    }
    case 'PatientStatusUpdate': {
      const patientId = getId(data, ['PatientId', 'patientId']);
      const status = sentenceCase(getValue(data, ['Status', 'status']));
      const source = getValue(data, ['SourceType', 'sourceType']);
      const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
      return {
        prefix: `Patient #${patientId} was `,
        statusLabel: status || 'Updated',
        suffix: `${source ? ` from ${source}` : ''} on ${date}.`,
      };
    }
    case 'AllergyStatusUpdate': {
      const patientId = getId(data, ['PatientId', 'patientId']);
      const allergyId = getId(data, ['PatientAllergyId', 'patientAllergyId']);
      const status = sentenceCase(getValue(data, ['Status', 'status']));
      const date = formatDateTime(getValue(data, ['StatusDateTime', 'statusDateTime']));
      return {
        prefix: `Allergy record #${allergyId} for patient #${patientId} was `,
        statusLabel: status || 'Updated',
        suffix: ` on ${date}.`,
      };
    }
    default:
      return null;
  }
};

const getEventStatusLabel = (eventType, data) => {
  switch (eventType) {
    case 'PrescriptionStatusUpdate':
    case 'PrescriptionResult':
      return getStatusLabel(getValue(data, ['PrescriptionStatus', 'prescriptionStatus']), PRESCRIPTION_STATUS_MAP);
    case 'MedicationStatusUpdate':
      return getStatusLabel(getValue(data, ['MedicationStatus', 'medicationStatus']), MEDICATION_STATUS_MAP);
    case 'PriorAuthorizationStatusUpdate':
      return sentenceCase(getValue(data, ['PriorAuthorizationCaseStatus', 'priorAuthorizationCaseStatus']));
    case 'PatientStatusUpdate':
    case 'AllergyStatusUpdate':
    case 'SelfReportedMedicationStatusUpdate':
    case 'PharmacyStatusUpdate':
      return sentenceCase(getValue(data, ['Status', 'status']));
    default:
      return '';
  }
};

export const getDoseSpotEventStatusLabel = getEventStatusLabel;

/** True when a notification row came from DoseSpot and carries the raw event payload needed to
 * format it - mirrors web's isDoseSpotApiNotification() in AllNotifications.jsx/UnreadNotifications.jsx. */
export const isDoseSpotApiNotification = (notification) =>
  String(notification?.notificationSource || notification?.source || '').toLowerCase().includes('dosespot') &&
  Boolean(notification?.payloadData);

/**
 * Normalize a raw DoseSpot event/notification row into a friendly notification object.
 * Input:  { message: eventType, payloadData: data, notificationSource, time, isRead, id }
 * Output: { id, source, eventType, title, summary, summaryParts, statusLabel, patientId, patientDisplay, notificationTime, isRead }
 */
export const processDoseSpotEvent = (rawEvent) => {
  const event = rawEvent && typeof rawEvent === 'object' ? rawEvent : {};
  const eventType = event.EventType ?? event.eventType ?? event.message ?? 'Unknown';
  const payload =
    event.Data ??
    event.data ??
    event.payloadData ??
    (() => {
      const { EventType, eventType: _eventType, Data, data, message, payloadData, ...rest } = event;
      return rest;
    })();
  const notificationTime = getEventTimestamp(payload) || event.time;

  return {
    id: event.id ?? generateId(),
    source: 'Pharmacy',
    notificationSource: event.notificationSource || 'dosespot',
    eventType,
    title: getDoseSpotEventTitle(eventType),
    summary: getDoseSpotEventSummary(payload, eventType),
    summaryParts: buildInlineStatusSummaryParts(eventType, payload),
    statusLabel: getEventStatusLabel(eventType, payload),
    patientId: getPatientId(payload),
    patientDisplay: getPatientDisplay(payload),
    payload,
    notificationTime: notificationTime || new Date().toISOString(),
    receivedAt: event.time || new Date().toISOString(),
    isRead: Boolean(event.isRead),
  };
};

export default processDoseSpotEvent;
