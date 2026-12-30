// The content script cannot read the storage (only the extension's own pages
// can), so the worker tells it when the saved data changed.
import { STORE_CHANGED } from '../shared/store-messages';

export function onStoreChanged(listener: () => void): void {
  chrome.runtime.onMessage.addListener((message: unknown, sender) => {
    if (sender.id !== chrome.runtime.id) return;
    if ((message as { type?: unknown } | null)?.type === STORE_CHANGED) listener();
  });
}
