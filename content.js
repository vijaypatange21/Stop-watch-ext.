(() => {
  if (window.__ytFloatingStopwatchLoaded) return;
  window.__ytFloatingStopwatchLoaded = true;

  const Stopwatch = window.YTStopwatch;
  const Storage = window.YTStopwatchStorage;
  const instances = new Map();
  const corners = ["top-right", "top-left", "bottom-right", "bottom-left"];
  let state;
  let pendingSharedState;
  let activeId = null;
  let renderFrame = 0;
  let saveQueue = Promise.resolve();
  let resizeObserver;
  let observedPlayer;
  let saveTimer;

  const formatTime = (milliseconds) => {
    const centiseconds = Math.floor(milliseconds / 10);
    const hundredths = centiseconds % 100;
    const seconds = Math.floor(centiseconds / 100) % 60;
    const minutes = Math.floor(centiseconds / 6000);
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    const clock = [hours, remainingMinutes, seconds]
      .map((part) => String(part).padStart(2, "0"))
      .join(":");
    return `${clock}.${String(hundredths).padStart(2, "0")}`;
  };

  function showError(message) {
    console.error(`YouTube Floating Stopwatch: ${message}`);
    for (const { element } of instances.values()) {
      const notice = element.querySelector(".sw-error");
      notice.textContent = message;
      notice.hidden = false;
      window.setTimeout(() => { notice.hidden = true; }, 5000);
    }
  }

  function snapshot() {
    state.stopwatches = [...instances.values()].map(({ record, timer }) => ({
      ...record,
      ...timer.snapshot()
    }));
    return structuredClone(state);
  }

  function persist() {
    if (!state) return;
    window.clearTimeout(saveTimer);
    saveTimer = undefined;
    saveQueue = saveQueue
      .then(() => Storage.save(snapshot()))
      .catch((error) => {
        showError(`Could not save settings: ${error.message}`);
      });
  }

  function schedulePersist() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(persist, 250);
  }

  function createWidget(record) {
    const timer = new Stopwatch(record);
    const element = document.createElement("section");
    element.className = "sw-widget";
    element.dataset.stopwatchId = record.id;
    element.setAttribute("aria-label", `${record.label} floating stopwatch`);
    element.innerHTML = `
      <header class="sw-header">
        <span class="sw-drag-handle" title="Drag to reposition">
          <span class="sw-grip" aria-hidden="true"></span>
          <span class="sw-label"></span>
        </span>
        <span class="sw-header-actions">
          <button class="sw-icon sw-settings-toggle" type="button" aria-label="Settings" title="Settings">•••</button>
          <button class="sw-icon sw-compact-toggle" type="button" aria-label="Collapse stopwatch" title="Collapse">−</button>
        </span>
      </header>
      <div class="sw-time" aria-live="off">00:00:00.00</div>
      <div class="sw-controls">
        <button class="sw-button sw-start" type="button">Start</button>
        <button class="sw-button sw-lap" type="button">Lap</button>
        <button class="sw-button sw-reset" type="button" aria-label="Reset">Reset</button>
      </div>
      <section class="sw-laps" aria-label="Lap history">
        <div class="sw-laps-heading">
          <span>LAPS <span class="sw-lap-count">0</span></span>
          <button class="sw-copy" type="button">Copy</button>
        </div>
        <ol class="sw-lap-list"></ol>
      </section>
      <section class="sw-settings" hidden>
        <label class="sw-setting-label">Name
          <input class="sw-name-input" type="text" maxlength="40" autocomplete="off">
        </label>
        <label class="sw-setting-range">Opacity
          <input class="sw-opacity-input" type="range" min="45" max="98" step="1">
        </label>
        <label class="sw-setting-range">Glass blur
          <input class="sw-blur-input" type="range" min="0" max="32" step="1">
        </label>
        <label class="sw-setting-label">Corner
          <select class="sw-placement-input">
            <option value="top-left">Top left</option>
            <option value="top-right">Top right</option>
            <option value="bottom-left">Bottom left</option>
            <option value="bottom-right">Bottom right</option>
            <option value="custom">Custom (drag to move)</option>
          </select>
        </label>
        <button class="sw-remove" type="button">Remove stopwatch</button>
      </section>
      <div class="sw-error" role="status" hidden></div>
    `;

    const instance = { record, timer, element };
    instances.set(record.id, instance);
    bindWidget(instance);
    updateWidget(instance);
    return instance;
  }

  function bindWidget(instance) {
    const { element, record, timer } = instance;
    const $ = (selector) => element.querySelector(selector);

    element.addEventListener("pointerdown", () => { activeId = record.id; }, { passive: true });
    element.addEventListener("keydown", (event) => event.stopPropagation());
    let ignoreCompactClick = false;
    element.addEventListener("click", (event) => {
      if (ignoreCompactClick) {
        ignoreCompactClick = false;
        event.preventDefault();
        return;
      }
      if (!record.compact || event.target.closest("button, input, select")) return;
      record.compact = false;
      updateWidget(instance);
      persist();
      positionCustom(instance);
    });

    $(".sw-start").addEventListener("click", (event) => {
      event.stopPropagation();
      timer.toggle();
      updateWidget(instance);
      persist();
      updateRenderLoop();
    });

    $(".sw-reset").addEventListener("click", (event) => {
      event.stopPropagation();
      timer.reset();
      record.laps = [];
      updateWidget(instance);
      persist();
      updateRenderLoop();
    });

    $(".sw-lap").addEventListener("click", (event) => {
      event.stopPropagation();
      const lap = timer.lap();
      record.laps.push({ id: crypto.randomUUID(), ...lap });
      updateWidget(instance);
      persist();
    });

    $(".sw-settings-toggle").addEventListener("click", (event) => {
      event.stopPropagation();
      const panel = $(".sw-settings");
      panel.hidden = !panel.hidden;
    });

    $(".sw-compact-toggle").addEventListener("click", (event) => {
      event.stopPropagation();
      record.compact = !record.compact;
      updateWidget(instance);
      persist();
      positionCustom(instance);
    });

    $(".sw-name-input").value = record.label;
    $(".sw-name-input").addEventListener("change", (event) => {
      record.label = event.currentTarget.value.trim().slice(0, 40) || "Stopwatch";
      updateWidget(instance);
      persist();
    });

    $(".sw-opacity-input").value = String(Math.round(record.opacity * 100));
    $(".sw-opacity-input").addEventListener("input", (event) => {
      record.opacity = Number(event.currentTarget.value) / 100;
      updateAppearance(instance);
      schedulePersist();
    });
    $(".sw-opacity-input").addEventListener("change", persist);

    $(".sw-blur-input").value = String(record.blur);
    $(".sw-blur-input").addEventListener("input", (event) => {
      record.blur = Number(event.currentTarget.value);
      updateAppearance(instance);
      schedulePersist();
    });
    $(".sw-blur-input").addEventListener("change", persist);

    $(".sw-placement-input").value = record.placement;
    $(".sw-placement-input").addEventListener("change", (event) => {
      record.placement = event.currentTarget.value;
      if (record.placement === "custom") positionCustom(instance);
      updateWidget(instance);
      persist();
    });

    $(".sw-remove").addEventListener("click", (event) => {
      event.stopPropagation();
      instances.delete(record.id);
      element.remove();
      if (activeId === record.id) activeId = instances.keys().next().value || null;
      persist();
      updateRenderLoop();
    });

    $(".sw-copy").addEventListener("click", async (event) => {
      event.stopPropagation();
      const laps = record.laps || [];
      if (laps.length === 0) {
        showError("There are no lap records to copy yet.");
        return;
      }
      const { fastest, slowest } = laps.reduce((result, lap) => ({
        fastest: Math.min(result.fastest, lap.durationMs),
        slowest: Math.max(result.slowest, lap.durationMs)
      }), { fastest: Number.POSITIVE_INFINITY, slowest: 0 });
      const lines = [
        `${record.label} — lap records`,
        ...laps.map((lap, index) => {
          const mark = fastest === slowest ? " (fastest / slowest)" :
            lap.durationMs === fastest ? " (fastest)" :
              lap.durationMs === slowest ? " (slowest)" : "";
          return `Lap ${index + 1}: ${formatTime(lap.durationMs)} — ${formatTime(lap.totalMs)} total${mark}`;
        })
      ];
      try {
        await navigator.clipboard.writeText(lines.join("\n"));
        $(".sw-copy").textContent = "Copied";
        window.setTimeout(() => { $(".sw-copy").textContent = "Copy"; }, 1400);
      } catch (error) {
        showError(`Could not copy lap records: ${error.message}`);
      }
    });

    let drag;
    const handle = $(".sw-drag-handle");
    const placeAtPointer = (event, dragState) => {
      const player = element.parentElement;
      if (!player) return;
      const playerBounds = player.getBoundingClientRect();
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      const maxX = Math.max(0, playerBounds.width - width - 12);
      const maxY = Math.max(0, playerBounds.height - height - 12);
      const left = Math.min(maxX, Math.max(12, event.clientX - playerBounds.left - dragState.offsetX));
      const top = Math.min(maxY, Math.max(12, event.clientY - playerBounds.top - dragState.offsetY));
      record.placement = "custom";
      record.x = maxX ? left / maxX : 0;
      record.y = maxY ? top / maxY : 0;
      updateWidget(instance);
      setCustomPixels(instance, left, top);
    };
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.target.closest("button")) return;
      const player = element.parentElement;
      if (!player) return;
      const bounds = element.getBoundingClientRect();
      drag = {
        pointerId: event.pointerId,
        offsetX: event.clientX - bounds.left,
        offsetY: event.clientY - bounds.top
      };
      handle.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    handle.addEventListener("pointermove", (event) => {
      if (!drag || drag.pointerId !== event.pointerId) return;
      placeAtPointer(event, drag);
    });
    const endDrag = (event) => {
      if (!drag || drag.pointerId !== event.pointerId) return;
      drag = null;
      persist();
    };
    handle.addEventListener("pointerup", endDrag);
    handle.addEventListener("pointercancel", endDrag);

    let compactDrag;
    const compactTime = $(".sw-time");
    compactTime.addEventListener("pointerdown", (event) => {
      if (!record.compact || event.button !== 0) return;
      const bounds = element.getBoundingClientRect();
      compactDrag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        offsetX: event.clientX - bounds.left,
        offsetY: event.clientY - bounds.top,
        moved: false
      };
      compactTime.setPointerCapture(event.pointerId);
    });
    compactTime.addEventListener("pointermove", (event) => {
      if (!compactDrag || compactDrag.pointerId !== event.pointerId) return;
      if (Math.hypot(event.clientX - compactDrag.startX, event.clientY - compactDrag.startY) > 3) {
        compactDrag.moved = true;
        placeAtPointer(event, compactDrag);
        event.preventDefault();
      }
    });
    const endCompactDrag = (event) => {
      if (!compactDrag || compactDrag.pointerId !== event.pointerId) return;
      const moved = compactDrag.moved;
      compactDrag = null;
      if (!moved) return;
      ignoreCompactClick = true;
      persist();
      window.setTimeout(() => { ignoreCompactClick = false; }, 0);
    };
    compactTime.addEventListener("pointerup", endCompactDrag);
    compactTime.addEventListener("pointercancel", endCompactDrag);
  }

  function updateAppearance(instance) {
    const { element, record } = instance;
    element.style.setProperty("--sw-opacity", String(record.opacity));
    element.style.setProperty("--sw-blur", `${record.blur}px`);
  }

  function setCustomPixels(instance, left, top) {
    instance.element.style.left = `${left}px`;
    instance.element.style.top = `${top}px`;
    instance.element.style.right = "auto";
    instance.element.style.bottom = "auto";
  }

  function positionCustom(instance) {
    if (instance.record.placement !== "custom" || !instance.element.parentElement) return;
    const player = instance.element.parentElement;
    const maxX = Math.max(0, player.clientWidth - instance.element.offsetWidth - 12);
    const maxY = Math.max(0, player.clientHeight - instance.element.offsetHeight - 12);
    setCustomPixels(instance, Math.max(12, instance.record.x * maxX), Math.max(12, instance.record.y * maxY));
  }

  function updateWidget(instance) {
    const { element, record, timer } = instance;
    if (record.placement !== "custom") {
      element.style.left = "";
      element.style.top = "";
      element.style.right = "";
      element.style.bottom = "";
    }
    element.classList.toggle("sw-compact", record.compact);
    element.classList.toggle("sw-hidden", !state.visible);
    element.dataset.placement = record.placement;
    element.style.setProperty("--sw-stack", String(record.stack));
    element.querySelector(".sw-label").textContent = record.label;
    if (document.activeElement !== element.querySelector(".sw-name-input")) {
      element.querySelector(".sw-name-input").value = record.label;
    }
    if (document.activeElement !== element.querySelector(".sw-opacity-input")) {
      element.querySelector(".sw-opacity-input").value = String(Math.round(record.opacity * 100));
    }
    if (document.activeElement !== element.querySelector(".sw-blur-input")) {
      element.querySelector(".sw-blur-input").value = String(record.blur);
    }
    element.querySelector(".sw-time").textContent = formatTime(timer.elapsed());
    element.querySelector(".sw-start").textContent = timer.running ? "Pause" : "Start";
    element.querySelector(".sw-start").setAttribute("aria-label", timer.running ? "Pause stopwatch" : "Start stopwatch");
    element.querySelector(".sw-compact-toggle").textContent = record.compact ? "＋" : "−";
    element.querySelector(".sw-compact-toggle").setAttribute("aria-label", record.compact ? "Expand stopwatch" : "Collapse stopwatch");
    element.querySelector(".sw-placement-input").value = record.placement;
    element.querySelector(".sw-lap-count").textContent = String(record.laps.length);
    renderLaps(instance);
    updateAppearance(instance);
  }

  function renderLaps(instance) {
    const { element, record } = instance;
    const list = element.querySelector(".sw-lap-list");
    const laps = record.laps || [];
    const { fastest, slowest } = laps.reduce((result, lap) => ({
      fastest: Math.min(result.fastest, lap.durationMs),
      slowest: Math.max(result.slowest, lap.durationMs)
    }), { fastest: Number.POSITIVE_INFINITY, slowest: -1 });
    const fragment = document.createDocumentFragment();
    laps.slice().reverse().forEach((lap, reverseIndex) => {
      const originalIndex = laps.length - reverseIndex;
      const row = document.createElement("li");
      row.className = "sw-lap-row";
      if (lap.durationMs === fastest) row.classList.add("sw-fastest");
      if (lap.durationMs === slowest) row.classList.add("sw-slowest");
      const number = document.createElement("span");
      number.textContent = fastest === slowest
        ? `Lap ${originalIndex} · fastest / slowest`
        : `Lap ${originalIndex}`;
      const duration = document.createElement("time");
      duration.textContent = formatTime(lap.durationMs);
      const total = document.createElement("span");
      total.className = "sw-lap-total";
      total.textContent = formatTime(lap.totalMs);
      row.append(number, duration, total);
      fragment.append(row);
    });
    list.replaceChildren(fragment);
  }

  function renderAll() {
    let anyRunning = false;
    for (const instance of instances.values()) {
      instance.element.querySelector(".sw-time").textContent = formatTime(instance.timer.elapsed());
      instance.element.querySelector(".sw-start").textContent = instance.timer.running ? "Pause" : "Start";
      anyRunning ||= instance.timer.running;
    }
    if (anyRunning && !document.hidden) {
      renderFrame = requestAnimationFrame(renderAll);
    } else {
      renderFrame = 0;
    }
  }

  function updateRenderLoop() {
    if (renderFrame) cancelAnimationFrame(renderFrame);
    renderFrame = 0;
    if ([...instances.values()].some(({ timer }) => timer.running) && !document.hidden) {
      renderFrame = requestAnimationFrame(renderAll);
    }
  }

  function attachWidgets() {
    const fullscreenPlayer = document.fullscreenElement?.closest?.(".html5-video-player");
    const player = fullscreenPlayer
      || document.querySelector("#movie_player.html5-video-player")
      || document.querySelector(".html5-video-player");
    if (!player) return;
    for (const instance of instances.values()) {
      if (instance.element.parentElement !== player) player.appendChild(instance.element);
      if (instance.record.placement === "custom") positionCustom(instance);
    }
    if (observedPlayer !== player) {
      if (resizeObserver) resizeObserver.disconnect();
      observedPlayer = player;
      resizeObserver = new ResizeObserver(() => {
        for (const instance of instances.values()) positionCustom(instance);
      });
      resizeObserver.observe(player);
    }
  }

  function assignInitialPosition(instance) {
    const player = instance.element.parentElement;
    if (!player) return;
    const width = instance.element.offsetWidth;
    const height = instance.element.offsetHeight;
    const maxX = Math.max(12, player.clientWidth - width - 12);
    const maxY = Math.max(12, player.clientHeight - height - 12);
    const cornersByName = {
      "top-left": [12, 12],
      "top-right": [maxX, 12],
      "bottom-left": [12, Math.max(12, player.clientHeight - height - 64)],
      "bottom-right": [maxX, Math.max(12, player.clientHeight - height - 64)]
    };
    const occupied = [...instances.values()]
      .filter((other) => other !== instance && other.element.parentElement === player)
      .map((other) => other.element.getBoundingClientRect());
    const overlaps = (left, top) => occupied.some((rect) =>
      left < rect.right + 12 && left + width + 12 > rect.left
      && top < rect.bottom + 12 && top + height + 12 > rect.top
    );
    const preferred = cornersByName[instance.record.placement] || cornersByName["top-right"];
    let position = !overlaps(...preferred) ? preferred : null;
    let cornerName = position ? instance.record.placement : null;

    if (!position) {
      for (const [name, candidate] of Object.entries(cornersByName)) {
        if (!overlaps(...candidate)) {
          position = candidate;
          cornerName = name;
          break;
        }
      }
    }

    if (!position) {
      const stepX = width + 14;
      const stepY = height + 14;
      for (let top = 12; top <= maxY && !position; top += stepY) {
        for (let left = 12; left <= maxX; left += stepX) {
          if (!overlaps(left, top)) {
            position = [left, top];
            break;
          }
        }
      }
    }

    if (!position) return;
    if (cornerName) {
      instance.record.placement = cornerName;
      instance.record.stack = 0;
      updateWidget(instance);
    } else {
      instance.record.placement = "custom";
      instance.record.x = position[0] / maxX;
      instance.record.y = position[1] / maxY;
      updateWidget(instance);
      setCustomPixels(instance, ...position);
    }
  }

  function addStopwatch() {
    const index = instances.size;
    const placement = corners[index % corners.length];
    const record = {
      id: crypto.randomUUID(),
      label: `Stopwatch ${index + 1}`,
      elapsedMs: 0,
      running: false,
      startedAtEpoch: null,
      savedAt: Date.now(),
      lastLapElapsedMs: 0,
      laps: [],
      opacity: 0.88,
      blur: 18,
      compact: false,
      placement,
      x: 0.72,
      y: 0.08,
      stack: Math.floor(index / corners.length)
    };
    const instance = createWidget(record);
    activeId = record.id;
    attachWidgets();
    assignInitialPosition(instance);
    persist();
    return instance;
  }

  function runCommand(command) {
    if (command === "open-stopwatch") {
      state.visible = true;
      if (instances.size === 0) {
        addStopwatch();
        return;
      }
      for (const instance of instances.values()) updateWidget(instance);
      persist();
      return;
    }
    if (command === "toggle-stopwatch") {
      state.visible = !state.visible;
      for (const instance of instances.values()) updateWidget(instance);
      persist();
      return;
    }
    const instance = instances.get(activeId) || instances.values().next().value;
    if (command === "new-stopwatch") {
      addStopwatch();
      return;
    }
    if (!instance) return;
    if (command === "toggle-timer") instance.timer.toggle();
    if (command === "reset-timer") {
      instance.timer.reset();
      instance.record.laps = [];
    }
    if (command === "record-lap") {
      instance.record.laps.push({ id: crypto.randomUUID(), ...instance.timer.lap() });
    }
    updateWidget(instance);
    persist();
    updateRenderLoop();
  }

  function isTypingTarget(target) {
    return target instanceof Element
      && (target.matches("input, textarea, select") || target.isContentEditable
        || Boolean(target.closest("[contenteditable='true']")));
  }

  function applySharedState(nextState) {
    if (!state) return;
    state.visible = nextState.visible;
    const recordsById = new Map(nextState.stopwatches.map((record) => [record.id, record]));

    for (const [id, instance] of instances) {
      const record = recordsById.get(id);
      if (!record) {
        instance.element.remove();
        instances.delete(id);
        continue;
      }
      Object.assign(instance.record, record);
      Object.assign(instance.timer, new Stopwatch(record));
      updateWidget(instance);
      recordsById.delete(id);
    }

    for (const record of recordsById.values()) createWidget(record);
    if (!instances.has(activeId)) activeId = instances.keys().next().value || null;
    state.stopwatches = [...instances.values()].map(({ record }) => record);
    attachWidgets();
    updateRenderLoop();
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    const stored = changes[Storage.key]?.newValue;
    if (areaName === "local" && stored) {
      const nextState = Storage.normalizeState(stored);
      if (state) applySharedState(nextState);
      else pendingSharedState = nextState;
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message.type !== "string") return;
    if (message.type === "YT_STOPWATCH_COMMAND") {
      if (isTypingTarget(document.activeElement)) {
        sendResponse({ ok: false, reason: "typing" });
        return;
      }
      runCommand(message.command);
      sendResponse({ ok: true });
    } else if (message.type === "YT_STOPWATCH_ADD") {
      addStopwatch();
      sendResponse({ ok: true });
    }
  });

  async function initialize() {
    try {
      state = pendingSharedState || await Storage.load();
      pendingSharedState = undefined;
      state.stopwatches.forEach((record) => createWidget(record));
      activeId = instances.keys().next().value || null;
      attachWidgets();
      updateRenderLoop();

      const observer = new MutationObserver(attachWidgets);
      observer.observe(document.documentElement, { childList: true, subtree: true });
      document.addEventListener("fullscreenchange", attachWidgets);
      document.addEventListener("yt-navigate-finish", attachWidgets);
      document.addEventListener("visibilitychange", () => {
        updateRenderLoop();
      });
    } catch (error) {
      console.error("YouTube Floating Stopwatch could not initialize:", error);
      const notice = document.createElement("div");
      notice.className = "sw-init-error";
      notice.textContent = `Stopwatch could not load: ${error.message}`;
      document.documentElement.append(notice);
    }
  }

  initialize();
})();
