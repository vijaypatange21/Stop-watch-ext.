# YouTube Floating Stopwatch

A lightweight Manifest V3 Chrome extension that places one or more glass-style stopwatches inside YouTube's video player. Because each widget is a child of the player, it remains visible in YouTube's native fullscreen mode and Chrome fullscreen.

## Features

- Independent stop, resume, reset, and lap controls for each stopwatch.
- Lap history with fastest/slowest identification and copy-to-clipboard.
- Compact pill mode, draggable placement, four corners or custom position.
- Per-widget label, opacity, and backdrop blur settings.
- State and lap history saved in `chrome.storage.local`.
- High precision while the tab is active using `performance.now()`. Animation-frame delays do not affect elapsed time; running state is also periodically checkpointed and restored across a page reload.
- macOS Option shortcuts, configurable in Chrome.
- YouTube SPA navigation and player replacement handling.

## Install in Chrome

1. Download or clone this project to your Mac.
2. In Chrome, open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and select this project folder.
5. Open or reload a YouTube video. The first stopwatch appears in the player.
6. Click the extension icon and choose **Add stopwatch** to create additional independent timers.

After updating source files, click **Reload** on the extension card and refresh the YouTube tab.

## Use

- Start / pause, reset, or record a lap from the widget.
- Open **•••** to edit the label, opacity, blur, or corner; drag the grip to set a custom position.
- Use the **−** control to collapse to a timer pill. Click the pill to expand it.
- Use **Copy** in the lap section to copy the lap list and fastest/slowest annotations.
- The remove action is in the widget settings.
- In macOS Chrome, the default shortcuts are **Option+S** (show/hide), **Option+P** (start/pause), **Option+R** (reset), and **Option+L** (lap). Commands target the last focused stopwatch, or the first available one.
- Change or unset shortcuts at [`chrome://extensions/shortcuts`](chrome://extensions/shortcuts). Chrome may require a reload of the YouTube tab after changing the extension.

## QA checklist

Run these checks in Chrome on macOS, including an Apple Silicon Mac and a Retina display:

- [ ] Normal playback and YouTube native fullscreen; widget remains clickable and visible.
- [ ] Chrome fullscreen and leaving/re-entering fullscreen.
- [ ] Add multiple stopwatches; verify timers, laps, settings, and removal are independent.
- [ ] Drag with a trackpad; test every corner and custom positioning after resizing the player.
- [ ] Option shortcuts and shortcut customization; verify typing into the label input does not trigger player shortcuts.
- [ ] Refresh a YouTube tab with a running timer and with saved laps.
- [ ] Navigate to another video through YouTube SPA controls; then replace/reload the player.
- [ ] Switch tabs or suspend the browser, then confirm the displayed elapsed time catches up.
- [ ] Compact mode, lap copy, fastest/slowest markers, and reduced-motion preference.
- [ ] Small and large player sizes, readable contrast, and widget placement near player edges.

## Project layout

- `stopwatch.js` — elapsed-time and lap timing.
- `storage.js` — validated `chrome.storage.local` state.
- `content.js` — widget controls, rendering, drag/resize, and YouTube lifecycle integration.
- `style.css` — isolated glass widget styling.
- `background.js` — routes Chrome command shortcuts to the active tab.
- `popup.html`, `popup.css`, `popup.js` — add-stopwatch control and shortcut guidance.
