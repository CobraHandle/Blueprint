# Blueprint

Blueprint is an all-in-one Discord bot built with **Node.js 20+**, **discord.js v14**, and JSON-file storage.

## Included systems

- **Tickets:** private ticket creation, staff claim/unclaim, add/remove members, close countdown, and text transcripts.
- **Applications:** modal-based applications, staff accept/deny/interview actions, and applicant status checks.
- **Moderation:** ban, kick, timeout, untimeout, warnings, warning lookup, purge, and slowmode.
- **Automation:** welcome, goodbye, and server-boost announcements.
- **Community:** giveaways with entry buttons, scheduled endings, winner selection, and rerolls.

## Installation

1. Install Node.js 20 or newer.
2. Clone or download this repository and run `npm install`.
3. Copy `.env.example` to `.env` and set `DISCORD_TOKEN` and `CLIENT_ID`.
4. Invite the bot using the `bot` and `applications.commands` scopes with only the permissions required by enabled features.
5. Enable **Server Members Intent** and **Message Content Intent** in the Discord Developer Portal. Member intent powers join/leave/boost events; message content is needed for readable ticket transcripts.
6. Run `npm test`, then `npm run deploy`, then `npm start`.

For a test server, set `GUILD_ID` before deploying commands. Remove it to deploy globally.

## First-time setup

1. Run `/setup` and select the channels, ticket category, and staff role.
2. Run `/ticket-panel` in the channel where members should open tickets.
3. Run `/application-panel` in the channel where members should apply.
4. Use `/giveaway-start` to create a giveaway.

## Hosting and data

Set the startup command to `npm start`. Set the install command to `npm install`. Store secrets as hosting environment variables; never commit a real token.

Blueprint stores data in `data/db.json`. The host must persist the `data` directory between restarts. If the JSON file is corrupt, Blueprint now preserves it under a timestamped backup name and stops rather than silently replacing it with an empty database.

JSON-file storage is suitable only for a small, single-process deployment. For a large public bot or multiple bot instances, migrate to a shared database with backups and access controls.

## Permissions

Grant only the permissions needed for the features you enable. The bot needs Manage Channels to create/delete tickets and appropriate channel permissions to send messages and read transcripts. Moderation actions require their corresponding Discord permissions. The bot's highest role must be above roles it needs to moderate.

## Security and privacy

- Never share or commit your bot token. If exposed, reset it in the Developer Portal.
- Keep `.env` private; it is ignored by Git.
- Ticket transcripts and applications can contain personal information. Restrict log-channel access, tell server members how submissions are used, and establish a retention/deletion policy.
- Run one bot process against a single JSON database. Do not run multiple instances against the same file.
