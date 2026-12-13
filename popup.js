const button = document.querySelector("#add-stopwatch");
const status = document.querySelector("#status");

function showStatus(message, isError = false) {
  status.textContent = message;
  status.dataset.error = String(isError);
}

button.addEventListener("click", async () => {
  button.disabled = true;
  showStatus("Adding stopwatch…");
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab || typeof tab.id !== "number" || !tab.url?.startsWith("https://www.youtube.com/")) {
      showStatus("Open a YouTube video first, then add a stopwatch.", true);
      return;
    }

    await new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tab.id, { type: "YT_STOPWATCH_ADD" }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error("Reload the YouTube tab after installing or updating the extension."));
          return;
        }
        if (!response?.ok) {
          reject(new Error("The stopwatch could not be added."));
          return;
        }
        resolve();
      });
    });
    showStatus("Stopwatch added to the video player.");
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    button.disabled = false;
  }
});
