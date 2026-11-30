// Server-Timing for a route (#179): how long each step took, so production times show in the browser's network
// panel. Step names describe our own steps only.
export function serverTimer(now: () => number = () => performance.now()) {
  const start = now();
  const steps: string[] = [];
  return {
    async time<T>(name: string, step: () => Promise<T>): Promise<T> {
      const t0 = now();
      try {
        return await step();
      } finally {
        steps.push(`${name};dur=${(now() - t0).toFixed(1)}`);
      }
    },
    header(): string {
      return [...steps, `total;dur=${(now() - start).toFixed(1)}`].join(', ');
    },
  };
}
