// Asks the worker which of the shown senses fits. The key and the sense texts
// stay with the worker: from here go the word and its sentence, nothing else.
import type { SenseAnswer } from '../core/model/suggest';
import type { Query } from '../core/resolve';
import type { SensePendingMessage, SenseRequest } from '../shared/model-messages';

const waiting = new Map<string, () => void>();
let listening = false;

function listen(): void {
  if (listening) return;
  listening = true;
  chrome.runtime.onMessage.addListener((message: unknown, sender) => {
    const notice = message as Partial<SensePendingMessage> | null;
    if (sender.id === chrome.runtime.id && notice?.type === 'sense:pending') waiting.get(notice.id!)?.();
  });
}

export async function askSense(query: Query, onPending: () => void): Promise<SenseAnswer> {
  const id = crypto.randomUUID();
  try {
    listen();
    waiting.set(id, onPending);
    const request: SenseRequest = { type: 'sense:suggest', id, ...query };
    const answer = (await chrome.runtime.sendMessage(request)) as SenseAnswer | undefined;
    return answer ?? { estado: 'omitido' };
  } catch {
    // An orphaned script after a reload: the lookup itself has said so.
    return { estado: 'omitido' };
  } finally {
    waiting.delete(id);
  }
}
