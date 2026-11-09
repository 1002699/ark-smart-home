# ARK Smart Home

Private React dashboard with a small server-side Home Assistant bridge. The browser never receives the Home Assistant access token. Dashboard state is polled every five seconds; the bridge exposes only the configured ARK entities and a narrow allowlist of helper actions.

## Run locally

1. Revoke any Home Assistant token previously pasted into chat or committed to source, then create a replacement token in your Home Assistant profile.
2. Install dependencies: `npm install`.
3. Copy `.env.example` to `.env` and set your Home Assistant URL and **new** token. Keep `.env` private; it is ignored by Git.
4. Start both the local API bridge and Vite: `npm run dev`.
5. Open `http://localhost:3000`.

The server reads `HA_URL` and `HA_TOKEN`; they are not Vite variables and are never bundled into JavaScript. If the bridge is not configured or Home Assistant is unreachable, the dashboard clearly shows demo/offline status and disables controls.

## Home Assistant entities

The frontend expects the entity IDs created by `home-assistant/packages/ark_mock_devices.yaml` and the supplied automations. Home Assistant may slug template sensor names differently; verify IDs in **Developer Tools → States** and adjust the allowlist/mapping in `server.js` and `src/App.jsx` if they differ. The app reads current sensor/helper states and can change the living-room target-temperature helper or press the two simulation buttons. Those are prototype helpers—not real HVAC or light service calls. Replace with verified real device integrations only after testing the automations safely.

## Production

Build with `npm run build`, then run `npm start` in an environment that has the private `.env` values configured. Keep the API server on a trusted network, use HTTPS/reverse-proxy authentication for remote access, and never publish a Home Assistant token in frontend code or a public repository.
