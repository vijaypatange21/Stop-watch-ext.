(() => {
  class Stopwatch {
    constructor(record) {
      const restoredElapsed = Number.isFinite(record.elapsedMs) ? record.elapsedMs : 0;
      const downtime = record.running && Number.isFinite(record.savedAt)
        ? Math.max(0, Date.now() - record.savedAt)
        : 0;

      this.elapsedMs = restoredElapsed + downtime;
      this.running = Boolean(record.running);
      this.startedAt = this.running ? performance.now() : 0;
      this.lastLapElapsedMs = Number.isFinite(record.lastLapElapsedMs)
        ? record.lastLapElapsedMs
        : 0;
    }

    elapsed() {
      return this.elapsedMs + (this.running ? performance.now() - this.startedAt : 0);
    }

    toggle() {
      if (this.running) {
        this.elapsedMs = this.elapsed();
        this.running = false;
        this.startedAt = 0;
      } else {
        this.startedAt = performance.now();
        this.running = true;
      }
    }

    reset() {
      this.elapsedMs = 0;
      this.lastLapElapsedMs = 0;
      this.startedAt = this.running ? performance.now() : 0;
    }

    lap() {
      const totalMs = this.elapsed();
      const durationMs = Math.max(0, totalMs - this.lastLapElapsedMs);
      this.lastLapElapsedMs = totalMs;
      return { totalMs, durationMs, at: Date.now() };
    }

    snapshot() {
      return {
        elapsedMs: this.elapsed(),
        running: this.running,
        savedAt: Date.now(),
        lastLapElapsedMs: this.lastLapElapsedMs
      };
    }
  }

  window.YTStopwatch = Stopwatch;
})();
