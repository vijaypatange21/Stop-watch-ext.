(() => {
  class Stopwatch {
    constructor(record) {
      this.elapsedMs = Number.isFinite(record.elapsedMs) ? record.elapsedMs : 0;
      this.running = Boolean(record.running);
      this.startedAtEpoch = this.running && Number.isFinite(record.startedAtEpoch)
        ? record.startedAtEpoch
        : this.running ? Date.now() : null;
      if (this.running && !Number.isFinite(record.startedAtEpoch) && Number.isFinite(record.savedAt)) {
        this.elapsedMs += Math.max(0, Date.now() - record.savedAt);
        this.startedAtEpoch = Date.now();
      }
      const elapsedSinceStart = this.running
        ? Math.max(0, Date.now() - this.startedAtEpoch)
        : 0;
      this.startedAtPerformance = this.running ? performance.now() - elapsedSinceStart : 0;
      this.lastLapElapsedMs = Number.isFinite(record.lastLapElapsedMs)
        ? record.lastLapElapsedMs
        : 0;
    }

    elapsed() {
      if (!this.running) return this.elapsedMs;
      const performanceElapsed = performance.now() - this.startedAtPerformance;
      const wallClockElapsed = Date.now() - this.startedAtEpoch;
      return this.elapsedMs + Math.max(0, performanceElapsed, wallClockElapsed);
    }

    toggle() {
      if (this.running) {
        this.elapsedMs = this.elapsed();
        this.running = false;
        this.startedAtEpoch = null;
        this.startedAtPerformance = 0;
      } else {
        this.startedAtEpoch = Date.now();
        this.startedAtPerformance = performance.now();
        this.running = true;
      }
    }

    reset() {
      this.elapsedMs = 0;
      this.lastLapElapsedMs = 0;
      this.startedAtEpoch = this.running ? Date.now() : null;
      this.startedAtPerformance = this.running ? performance.now() : 0;
    }

    lap() {
      const totalMs = this.elapsed();
      const durationMs = Math.max(0, totalMs - this.lastLapElapsedMs);
      this.lastLapElapsedMs = totalMs;
      return { totalMs, durationMs, at: Date.now() };
    }

    snapshot() {
      return {
        elapsedMs: this.elapsedMs,
        running: this.running,
        startedAtEpoch: this.startedAtEpoch,
        savedAt: Date.now(),
        lastLapElapsedMs: this.lastLapElapsedMs
      };
    }
  }

  window.YTStopwatch = Stopwatch;
})();
