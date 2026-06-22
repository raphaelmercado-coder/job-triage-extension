// Send a message to the service worker with retries. A just-reloaded or idle MV3
// worker can drop the first message (resolves undefined, or rejects with
// "receiving end does not exist") before it finishes waking; a short retry fixes it.
export async function sendToWorker(message, tries = 3) {
  for (let i = 0; i < tries; i++) {
    const r = await chrome.runtime.sendMessage(message).catch(() => undefined);
    if (r !== undefined) return r;
    await new Promise((res) => setTimeout(res, 300));
  }
  return undefined;
}
