chrome.commands.onCommand.addListener(async (command) => {
  const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const youtubeTabs = await chrome.tabs.query({ url: "https://www.youtube.com/*" });
  const tab = youtubeTabs.find((candidate) => candidate.id === activeTab?.id) || youtubeTabs[0];
  if (!tab || typeof tab.id !== "number") return;

  chrome.tabs.sendMessage(tab.id, {
    type: "YT_STOPWATCH_COMMAND",
    command
  }, () => {
    if (chrome.runtime.lastError) {
      console.warn("YouTube Floating Stopwatch: command is only available on YouTube.", chrome.runtime.lastError.message);
    }
  });
});
