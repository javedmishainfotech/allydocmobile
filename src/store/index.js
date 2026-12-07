import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import orgReducer from './slices/orgSlice';
import doctorDashboardReducer from './slices/doctorDashboardSlice';
import menuReducer from './slices/menuSlice';
import notificationReducer from './slices/notificationSlice';
import nurseDashboardReducer from './slices/nurseDashboardSlice';
import nursePendingAppointmentsReducer from './slices/nursePendingAppointmentsSlice';
import userManagementReducer from './slices/userManagementSlice';
import patientDashboardReducer from './slices/patientDashboardSlice';
import patientsReducer from './slices/patientsSlice';
import patientAppointmentsReducer from './slices/patientAppointmentsSlice';
import manageAppointmentsReducer from './slices/manageAppointmentsSlice';
import bookingReducer from './slices/bookingSlice';
import callReducer from './slices/callSlice';
import chatReducer from './slices/chatSlice';
import diseaseAssessmentReducer from './slices/diseaseAssessmentSlice';
import doctorsListReducer from './slices/doctorsListSlice';
import doseSpotClinicalReducer from './slices/doseSpotClinicalSlice';
import forgotPasswordReducer from './slices/forgotPasswordSlice';
import identityProofingReducer from './slices/identityProofingSlice';
import patientPaymentsReducer from './slices/patientPaymentsSlice';
import patientPharmacyReducer from './slices/patientPharmacySlice';
import pendingRequestDetailsReducer from './slices/pendingRequestDetailsSlice';
import prescriptionReducer from './slices/prescriptionSlice';
import profileReducer from './slices/profileSlice';
import registerReducer from './slices/registerSlice';
import settingsReducer from './slices/settingsSlice';
import subscriptionReducer from './slices/subscriptionSlice';
import supportReducer from './slices/supportSlice';
import treatmentPlanReducer from './slices/treatmentPlanSlice';

export const store = configureStore({
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      // uploadChatImages' onProgress callback is intentionally non-serializable (a progress
      // reporter, not state) - everything else still gets the default serializability check.
      // profileSlice's createPatientProfile/updatePatientProfile thunks need the same treatment:
      // file uploads (profile image, licence file, qualifications) need multipart, not JSON, so
      // their arg is `{ formData: <FormData instance> }` (useProfile.js wraps it before
      // dispatching) - ignored by nested path, same as onProgress, rather than by full action
      // type, so the rest of each action (and the state tree - profileSlice has no extraReducers
      // at all, so nothing ever lands in state from these anyway) still gets checked normally.
      serializableCheck: {
        ignoredActionPaths: ['meta.arg.onProgress', 'meta.arg.formData'],
      },
      // Dev-only: deep-freezes and diffs the ENTIRE state tree on every single dispatch to catch
      // accidental mutations. With 30 slices now in the store (the service->slice->hook retrofit),
      // that full-tree walk is expensive enough on React Native's JS thread to visibly freeze the
      // UI on screens that dispatch often (e.g. ManageAppointments) - this is the actual cause,
      // not the unrelated "multiple React Native hosts" DevTools Performance-tab message. Disabled
      // here since it has no effect in a release build anyway (RTK already no-ops it there) and
      // `serializableCheck` above still catches the far more common real mistake (the kind of
      // non-serializable-value bug this exact check surfaced recently).
      immutableCheck: false,
    }),
  reducer: {
    auth: authReducer,
    org: orgReducer,
    doctorDashboard: doctorDashboardReducer,
    menu: menuReducer,
    notifications: notificationReducer,
    nurseDashboard: nurseDashboardReducer,
    nursePendingAppointments: nursePendingAppointmentsReducer,
    userManagement: userManagementReducer,
    patientDashboard: patientDashboardReducer,
    patients: patientsReducer,
    patientAppointments: patientAppointmentsReducer,
    manageAppointments: manageAppointmentsReducer,
    booking: bookingReducer,
    call: callReducer,
    chat: chatReducer,
    diseaseAssessment: diseaseAssessmentReducer,
    doctorsList: doctorsListReducer,
    doseSpotClinical: doseSpotClinicalReducer,
    forgotPassword: forgotPasswordReducer,
    identityProofing: identityProofingReducer,
    patientPayments: patientPaymentsReducer,
    patientPharmacy: patientPharmacyReducer,
    pendingRequestDetails: pendingRequestDetailsReducer,
    prescription: prescriptionReducer,
    profile: profileReducer,
    register: registerReducer,
    settings: settingsReducer,
    subscription: subscriptionReducer,
    support: supportReducer,
    treatmentPlan: treatmentPlanReducer,
  },
});
