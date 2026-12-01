// Optional host permission that lets the in-page "Quét ảnh màn hình" button capture the tab.
// Without it, Chrome only allows captureVisibleTab after the toolbar button, the context menu or
// the keyboard shortcut (activeTab). It is never a required permission.
export const ALL_URLS = "<all_urls>";

export async function hasScanPermission(): Promise<boolean> {
  try {
    return await chrome.permissions.contains({ origins: [ALL_URLS] });
  } catch {
    return false;
  }
}

/** Must be called directly from a click handler (user gesture). */
export async function requestScanPermission(): Promise<boolean> {
  try {
    return await chrome.permissions.request({ origins: [ALL_URLS] });
  } catch {
    return false;
  }
}

export async function removeScanPermission(): Promise<boolean> {
  try {
    return await chrome.permissions.remove({ origins: [ALL_URLS] });
  } catch {
    return false;
  }
}
