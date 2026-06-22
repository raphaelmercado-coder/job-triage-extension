// Content script. Runs on the active tab the user is already viewing,
// logged in as themselves. It only reads the page on request from the popup —
// no scraping at scale.
//
// extractors.js is listed before this file in the manifest, so
// globalThis.JobTriageExtractors is already defined here.

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== 'GET_JOB_TEXT') return false;
  try {
    const out = globalThis.JobTriageExtractors.extract();
    sendResponse(out);
  } catch (e) {
    sendResponse({ text: '', company: '', role: '', url: location.href, adapter: 'error', error: String(e) });
  }
  return true; // keep the message channel open for the sync response
});
