export class Meter {
  context = new AudioContext();
  input?: () => number;
  output?: () => number;
  speech = 0;
  silence = 0;
  private last = 0;
  monitor(stream: MediaStream) {
    const analyzer = this.context.createAnalyser();
    analyzer.fftSize = 2048;
    this.context.createMediaStreamSource(stream).connect(analyzer);
    const data = new Float32Array(analyzer.fftSize);
    return () => {
      analyzer.getFloatTimeDomainData(data);
      return Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length);
    };
  }
  sample(active: boolean) {
    const now = this.context.currentTime;
    const duration = Math.min(0.3, now - this.last);
    this.last = now;
    const volume = this.input?.() ?? 0;
    if (active && this.input && this.context.state === "running") {
      if (volume > 0.016) this.speech += duration;
      else this.silence += duration;
    }
    return {
      mic: Math.min(1, volume * 9),
      speaker: Math.min(1, (this.output?.() ?? 0) * 10),
    };
  }
  close() {
    void this.context.close();
  }
}
