/**
 * Possessed — MV3 service worker.
 * - The toolbar button opens the side panel (the Séance Console).
 * - Keyboard shortcuts possess, enter the Void or exorcise the current tab.
 * - Fetches images and cloud API calls for the content script.
 */

import { routeMessage } from './worker/router';
import { SHORTCUT_COMMANDS } from './shared/messages';
import type { ContentReply, ShortcutId, ToContent } from './shared/messages';
import { loadSettings } from './shared/settings-store';

function enablePanelOnClick(): void {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((err: unknown) => {
    console.error('[possessed] could not set side panel behaviour', err);
  });
}

chrome.runtime.onInstalled.addListener(enablePanelOnClick);
chrome.runtime.onStartup.addListener(enablePanelOnClick);

/** Inject the content script unless it is already there. */
async function ensureContentScript(tabId: number): Promise<void> {
  try {
    const pong = await chrome.tabs.sendMessage(tabId, { kind: 'possessed-ping' } satisfies ToContent);
    if (pong) return;
  } catch {
    // not injected yet
  }
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
}

chrome.commands.onCommand.addListener((command, tab) => {
  void (async () => {
    if (!tab?.id || !(command in SHORTCUT_COMMANDS)) return;
    const settings = await loadSettings();
    if (!settings.safetyAccepted) {
      // The one-time motion notice lives in the console. A shortcut is a user gesture, so this is allowed.
      await chrome.sidePanel.open({ tabId: tab.id });
      return;
    }
    try {
      await ensureContentScript(tab.id);
      const reply = (await chrome.tabs.sendMessage(tab.id, {
        kind: 'possessed-command',
        command: SHORTCUT_COMMANDS[command as ShortcutId],
      } satisfies ToContent)) as ContentReply | undefined;
      if (reply && !reply.ok) console.warn('[possessed] shortcut failed:', reply.error);
    } catch (err) {
      console.warn('[possessed] this page cannot be possessed:', err);
    }
  })();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  const reply = routeMessage(message, { fetch: (input, init) => fetch(input, init) });
  void reply.then((r) => {
    if (r !== undefined) sendResponse(r);
  });
  // Keep the channel open only for messages the router handles.
  return (message as { kind?: unknown })?.kind === 'possessed-fetch';
});
