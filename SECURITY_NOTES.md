# Security notes

Based on code review and a pattern search for secrets (none found, only `.env.example` present). Nothing has been run or penetration tested.

## Fix before anyone outside the team can reach it
1. **No user accounts or roles.** One shared key controls everything, including siren and crane stop. Add logins with roles.
2. **Localhost is trusted.** Behind a reverse proxy or tunnel (ngrok, etc.) visitors can look local. Require the key for everyone there.
3. **PUBLIC_DEMO=true exposes all viewing:** camera streams, snapshots, worker details, CSV export, live alerts. Use it with sample data only.
4. **Keep Modbus on the simulator** until accounts, audit logging and hardware testing exist.

## Fix before real use
5. No rate limiting (key guessing, heavy AI requests, disk filling).
6. No audit log of who triggered controls or changed incidents.
7. The access-key cookie is readable by page scripts. Use a server-set HttpOnly session.
8. Worker images and health figures need consent, a retention period and encryption.
9. Uploads are checked by size and extension, not content; old files are never deleted.
10. Dependencies are not pinned. Run `pip-audit` and `npm audit`.
11. SQLite foreign keys are not enforced; no migrations or backups.
12. `ai/` scripts are only partly reviewed.

## For a public demo (safest)
Run on your own laptop without a tunnel, leave PUBLIC_DEMO=false, use sample data, and never commit `.env`.
