import Constants from 'expo-constants';

/**
 * Verified routes ported from AllyDocReactApp's src/routes.jsx - every path
 * here was confirmed to exist and render real content before being added.
 * Do not add an entry unless it's been verified against the web app's
 * actual routing, per the same rule the web app itself follows.
 *
 * WEB_APP_BASE_URL is the web app's own hosting domain (not the backend API
 * domain, which is a different host - see src/api/client.js) - read from the
 * ALLYDOC_WEB_APP_BASE_URL env var (app.config.js -> expo-constants), same
 * as apiBaseUrl/paymentUrl/signalRUrl, falling back to the known default.
 * Do not set that env var to a local dev server (e.g. "http://localhost:5173")
 * for an on-device/emulator build - "localhost" there means the device itself,
 * not your machine, so every legal link (Terms, Privacy, Contact Us, FAQ,
 * Refund Policy) would fail to load.
 */
export const WEB_APP_BASE_URL =
  Constants.expoConfig?.extra?.webAppBaseUrl || 'https://allydoc-app-dev.digitalnoticeboard.biz';

// Opened in-app via WebView (src/pages/legal/LegalWebViewScreen.jsx) - every page in this
// list, including Contact Us/FAQ/Refund Policy, stays inside the app rather than handing off
// to the device browser.
//
// `?embedded=1`: these pages are web's own public marketing routes, sharing its LandingPage
// Header (Login/Sign Up/Book Appointment - meant for an anonymous website visitor) - showing
// that same header to an already-logged-in app user made no sense (tapping "Book Appointment"
// even bounced out to the device's own browser). This flag tells Header.jsx it's being loaded
// inside the app's WebView so it can hide those action buttons and show only the page content.
export const IN_APP_LEGAL_PAGES = {
  termsAndConditions: {
    title: 'Terms & Conditions',
    url: `${WEB_APP_BASE_URL}/terms-and-conditions?embedded=1`,
  },
  privacyPolicy: {
    title: 'Privacy Policy',
    url: `${WEB_APP_BASE_URL}/privacy-policy?embedded=1`,
  },
  contactUs: {
    title: 'Contact Us',
    url: `${WEB_APP_BASE_URL}/Contact-us?embedded=1`, // exact casing from routes.jsx
  },
  faq: {
    title: 'FAQ',
    url: `${WEB_APP_BASE_URL}/faq?embedded=1`,
  },
  refundPolicy: {
    title: 'Refund Policy',
    url: `${WEB_APP_BASE_URL}/refund-policy?embedded=1`,
  },
};
