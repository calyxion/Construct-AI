# Construct AI: notes for judges

## Simulated for the demo
- Fine payments return a made-up transaction; no money moves.
- Fine SMS returns the message text; nothing is sent.
- Pending fines and sample events are demo data.
- SAP sync, siren and crane controls: confirm with the team before claiming real hardware or SAP.

- The demo scenario menu loads built-in sample figures and workers.

- Workforce details (including heart rate and fatigue), weekly figures, BIM positions, lens warnings, SAP sync and the OSHA report are fixed or random sample data.
- Workers added from the app are listed only until the server restarts.

## Security added
- Only this machine, or a holder of the API key, can use the API.
- Video uploads get server-chosen names and limited types; uploads are size limited.
- Browser access limited to the configured frontend.

## Still needed before production
- Real user accounts and roles, and an audit trail for siren and crane actions.
- HTTPS, rate limiting, and consent and retention rules for worker images.
