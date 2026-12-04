const DEFAULT_MAX_ATTEMPTS = 10;

// navigation.getState() only reports the CLOSEST navigator's own route table (e.g. the
// bottom tab navigator Dashboard lives in) - a screen registered on an ANCESTOR navigator
// (IdentityProofing lives on the parent Stack.Navigator in RoleNavigator.jsx) never shows up
// there, so the check has to walk up the navigator tree the same way navigate() itself does.
function isRouteRegistered(navigation, name) {
  let current = navigation;
  while (current) {
    if (current.getState?.()?.routeNames?.includes(name)) return true;
    current = current.getParent?.();
  }
  return false;
}

/**
 * Navigates to `name` only once React Navigation has actually registered it somewhere in
 * the navigator tree. A screen that comes from an async, menu-fetch-driven list (e.g.
 * RoleNavigator's `pushedItems`) can still be a frame or more away from being "known" even
 * after it renders in JSX, so a single requestAnimationFrame delay isn't reliably enough -
 * this retries across frames (bounded) instead of assuming one frame is always enough.
 */
export function navigateWhenReady(navigation, name, params, attempts = DEFAULT_MAX_ATTEMPTS) {
  if (isRouteRegistered(navigation, name)) {
    navigation.navigate(name, params);
    return;
  }
  if (attempts <= 0) {
    console.warn(`[navigation] gave up waiting for route "${name}" to register, navigating anyway`);
    navigation.navigate(name, params);
    return;
  }
  requestAnimationFrame(() => navigateWhenReady(navigation, name, params, attempts - 1));
}
