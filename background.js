// Downloads are done here (not in the popup) because the "Save As" dialog
// steals focus and closes the popup, which would kill the download request.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== "download") return;

  const url = "data:" + msg.mime + ";charset=utf-8," + encodeURIComponent(msg.content);
  chrome.downloads.download(
    { url, filename: msg.filename, saveAs: msg.saveAs, conflictAction: "uniquify" },
    (id) => {
      const err = chrome.runtime.lastError;
      sendResponse(err ? { ok: false, error: err.message } : { ok: true, id });
    }
  );
  return true; // keep the channel open for the async response
});
