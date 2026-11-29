// Real integrations we don't have access to yet (Zocdoc needs partner approval; Walgreens needs an
// API key and a WebView host). Each method fails loudly so CAREAGENT_MOCKS=false is never silent.
export class NotConfiguredError extends Error {
  constructor(service: string) {
    super(`${service} is not connected yet. Set CAREAGENT_MOCKS=true to use the demo data.`);
  }
}
