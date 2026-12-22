# Security Policy

## 🔐 API Key Safety

QuestCraft never bundles provider API keys into the browser build. Shared gateway keys (`OPENROUTER_API_KEY`, `NVIDIA_API_KEY`) live only in the edge function's server-side environment. Keys you enter yourself in **Settings → AI connection** stay in this tab's `sessionStorage` and are cleared when the tab closes. Do not put provider keys in Vite client env files or commit them to the repository.

## 🐛 Reporting a Vulnerability

If you find a security issue, **do not** open a public issue. Email `security@cashlessconsumer.in` directly.

We'll respond within 48 hours and coordinate disclosure.
