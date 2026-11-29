// Mocks wait a little so the agent's progress steps are visible. Tests set CAREAGENT_MOCK_DELAY=0.
export function mockDelay(minMs: number, maxMs = minMs) {
  const scale = process.env.CAREAGENT_MOCK_DELAY === "0" ? 0 : 1;
  const ms = scale * (minMs + Math.random() * (maxMs - minMs));
  return new Promise<void>((r) => setTimeout(r, ms));
}
