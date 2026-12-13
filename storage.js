(() => {
  const KEY = "youtubeFloatingStopwatch";
  const placements = new Set(["top-left", "top-right", "bottom-left", "bottom-right", "custom"]);

  function number(value, fallback, min, max) {
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  }

  function normalizeLap(lap) {
    if (!lap || typeof lap !== "object") return null;
    return {
      id: typeof lap.id === "string" ? lap.id : crypto.randomUUID(),
      totalMs: number(lap.totalMs, 0, 0, Number.MAX_SAFE_INTEGER),
      durationMs: number(lap.durationMs, 0, 0, Number.MAX_SAFE_INTEGER),
      at: number(lap.at, Date.now(), 0, Number.MAX_SAFE_INTEGER)
    };
  }

  function normalizeStopwatch(item, index) {
    const source = item && typeof item === "object" ? item : {};
    const laps = Array.isArray(source.laps)
      ? source.laps.map(normalizeLap).filter(Boolean)
      : [];
    const requestedPlacement = placements.has(source.placement) ? source.placement : "top-right";

    return {
      id: typeof source.id === "string" && source.id ? source.id : crypto.randomUUID(),
      label: typeof source.label === "string" ? source.label.slice(0, 40) : `Stopwatch ${index + 1}`,
      elapsedMs: number(source.elapsedMs, 0, 0, Number.MAX_SAFE_INTEGER),
      running: source.running === true,
      savedAt: number(source.savedAt, Date.now(), 0, Number.MAX_SAFE_INTEGER),
      startedAtEpoch: number(source.startedAtEpoch, null, 0, Number.MAX_SAFE_INTEGER),
      lastLapElapsedMs: number(source.lastLapElapsedMs, 0, 0, Number.MAX_SAFE_INTEGER),
      laps,
      opacity: number(source.opacity, 0.88, 0.45, 0.98),
      blur: number(source.blur, 18, 0, 32),
      compact: source.compact === true,
      placement: requestedPlacement,
      x: number(source.x, 0.72, 0, 1),
      y: number(source.y, 0.08, 0, 1),
      stack: number(source.stack, 0, 0, 100)
    };
  }

  function normalizeState(value) {
    const source = value && typeof value === "object" ? value : {};
    const stopwatches = Array.isArray(source.stopwatches)
      ? source.stopwatches.map(normalizeStopwatch)
      : [];
    const seenIds = new Set();
    for (const stopwatch of stopwatches) {
      while (seenIds.has(stopwatch.id)) stopwatch.id = crypto.randomUUID();
      seenIds.add(stopwatch.id);
    }
    return {
      version: 2,
      visible: source.visible !== false,
      stopwatches
    };
  }

  async function load() {
    const result = await chrome.storage.local.get(KEY);
    const state = normalizeState(result[KEY]);
    if (state.stopwatches.length === 0) {
      state.stopwatches.push(normalizeStopwatch({
        id: crypto.randomUUID(),
        label: "Stopwatch 1",
        placement: "top-right"
      }, 0));
      await save(state);
    }
    return state;
  }

  async function save(value) {
    await chrome.storage.local.set({ [KEY]: normalizeState(value) });
  }

  window.YTStopwatchStorage = { key: KEY, load, save, normalizeState };
})();
