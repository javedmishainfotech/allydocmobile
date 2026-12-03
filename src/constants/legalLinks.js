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
 */
export const WEB_APP_BASE_URL =
  Constants.expoConfig?.extra?.webAppBaseUrl || 'https://allydoc-app-dev.digitalnoticeboard.biz';

// Opened in-app via WebView (src/pages/legal/LegalWebViewScreen.jsx) - every page in this
// list, including Contact Us/FAQ/Refund Policy, stays inside the app rather than handing off
// to the device browser.
export const IN_APP_LEGAL_PAGES = {
  termsAndConditions: {
    title: 'Terms & Conditions',
    url: `${WEB_APP_BASE_URL}/terms-and-conditions`,
  },
  privacyPolicy: {
    title: 'Privacy Policy',
    url: `${WEB_APP_BASE_URL}/privacy-policy`,
  },
  contactUs: {
    title: 'Contact Us',
    url: `${WEB_APP_BASE_URL}/Contact-us`, // exact casing from routes.jsx
  },
  faq: {
    title: 'FAQ',
    url: `${WEB_APP_BASE_URL}/faq`,
  },
  refundPolicy: {
    title: 'Refund Policy',
    url: `${WEB_APP_BASE_URL}/refund-policy`,
  },
};
