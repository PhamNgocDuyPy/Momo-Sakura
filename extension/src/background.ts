import { handleCheckPort } from "./background/check";
import { handleScanPort } from "./background/scan";
import { triggerTab } from "./background/trigger";
import { CHECK_PORT_NAME, SCAN_PORT_NAME } from "./shared/types";
export const MENU_ID = "guardian-check-selection";
export const MENU_TITLE = "Kiểm tra bằng MoMo Guardian";
export const SCAN_MENU_ID = "guardian-scan-screenshot";
export const SCAN_MENU_TITLE = "Quét ảnh màn hình bằng MoMo Guardian";
export const COMMAND_ID = "check-selection";
export const SCAN_COMMAND_ID = "scan-screenshot";
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_ID, title: MENU_TITLE, contexts: ["selection"] });
    // On the page itself, not only on a selection (Requirement 39.1).
    chrome.contextMenus.create({
      id: SCAN_MENU_ID,
      title: SCAN_MENU_TITLE,
      contexts: ["page", "selection", "frame", "image", "link"],
    });
  });
});
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === CHECK_PORT_NAME) handleCheckPort(port);
  else if (port.name === SCAN_PORT_NAME) handleScanPort(port);
});
/** Menu, shortcut and toolbar button all grant activeTab, so the screenshot works on any page. */
function scanTab(tabId: number | undefined): void {
  if (tabId !== undefined) {
    void triggerTab(tabId, undefined, "screenshot");
    return;
  }
  void chrome.tabs.query({ active: true, currentWindow: true }).then(([active]) => {
    if (active?.id !== undefined) void triggerTab(active.id, undefined, "screenshot");
  });
}
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID && tab?.id !== undefined) void triggerTab(tab.id, info.selectionText);
  else if (info.menuItemId === SCAN_MENU_ID) scanTab(tab?.id);
});
chrome.action.onClicked.addListener((tab) => scanTab(tab.id));
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === SCAN_COMMAND_ID) {
    scanTab(tab?.id);
    return;
  }
  if (command !== COMMAND_ID) return;
  if (tab?.id !== undefined) {
    void triggerTab(tab.id);
    return;
  }
  void chrome.tabs.query({ active: true, currentWindow: true }).then(([active]) => {
    if (active?.id !== undefined) void triggerTab(active.id);
  });
});