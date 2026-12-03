import 'react-native-get-random-values';
import { registerRootComponent } from 'expo';
// Defines the background notification task (expo-notifications requires this at module scope of
// a file required early - see src/services/pushNotifications.js for what the task does).
import { registerBackgroundNotificationTask, registerFirebaseBackgroundMessageHandler } from './src/services/pushNotifications';

import App from './App';

// RN's own dev-mode unhandled-rejection reporter (Libraries/promiseRejectionTrackingOptions.js,
// installed via Hermes's enablePromiseRejectionTracker) calls ExceptionsManager.handleException(),
// which has been throwing "undefined is not a function" on its own, masking whatever the REAL
// rejection was - the error the console shows is this reporter crashing, not the original bug.
// Overriding it with a plain console.error means the actual rejection reason/stack finally gets
// logged instead, and this override can never itself crash.
if (__DEV__ && global.HermesInternal?.enablePromiseRejectionTracker) {
  global.HermesInternal.enablePromiseRejectionTracker({
    allRejections: true,
    onUnhandled: (id, rejection) => {
      try {
        // eslint-disable-next-line no-console
        console.error(`Unhandled promise rejection (id: ${id}):`, rejection, rejection?.stack);
      } catch {
        // Never let the reporter itself throw.
      }
    },
    onHandled: (id) => {
      try {
        // eslint-disable-next-line no-console
        console.warn(`Promise rejection handled (id: ${id})`);
      } catch {
        // Never let the reporter itself throw.
      }
    },
  });
}

registerBackgroundNotificationTask();
registerFirebaseBackgroundMessageHandler();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
