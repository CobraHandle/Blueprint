# Blueprint

Blueprint is an all-in-one Discord bot built with **Node.js**, **discord.js v14**, and JSON-file storage.

## Included systems

- **Tickets:** private ticket creation, staff claim/unclaim, add/remove members, close countdown, and text transcripts.
- **Applications:** modal-based applications, staff accept/deny/interview actions, and applicant status checks.
- **Moderation:** ban, kick, timeout, untimeout, warnings, warning lookup, purge, and slowmode.
- **Automation:** welcome, goodbye, and server-boost announcements.
- **Community:** giveaways with entry buttons, scheduled endings, winner selection, and rerolls.

## Requirements

- Node.js 20 or newer
- A Discord application and bot token
- A hosting service that keeps the bot online and preserves its files

## Installation

1. Download or clone this repository.
2. Run `npm install`.
3. Copy `.env.example` to `.env`.
4. Add your bot token and application/client ID to the environment variables.
5. Invite the bot with the `bot` and `applications.commands` scopes. Give it the permissions it needs for the features you enable.
6. Enable **Server Members Intent** in the Discord Developer Portal. Enable **Message Content Intent** only if you later add features that read message text.
7. Run `npm run deploy` to register slash commands.
8. Run `npm start` to start Blueprint.

For a test server, set `GUILD_ID` in the environment before deploying commands. Remove it to deploy globally.

## First-time setup

1. Run `/setup` and select the channels, ticket category, and staff role you want.
2. Run `/ticket-panel` in the channel where members should open tickets.
3. Run `/application-panel` in the channel where members should apply.
4. Use `/giveaway-start` to create a giveaway.

## Hosting notes

Set the startup command to `npm start`. Set the install/build command to `npm install`. Store `DISCORD_TOKEN` and `CLIENT_ID` as hosting environment variables; never commit a real token to GitHub.

Blueprint writes data to `data/db.json` and creates that file automatically. **The host must preserve the `data` folder between restarts.** JSON-file storage is suitable for a small single-process deployment; for a large public bot operating across many servers, a shared database is safer because multiple instances cannot safely write to one local JSON file.

## Important permissions

Blueprint needs the relevant channel, role, message, and moderation permissions. Its highest role must be above roles it needs to moderate. The bot needs Manage Channels to create and delete tickets, Manage Roles/Manage Channels as appropriate for overwrites, and View Channel/Send Messages/Read Message History for ticket transcripts.

## Security

- Never share your bot token.
- If a token is exposed, reset it in the Discord Developer Portal immediately.
- Keep `.env` private. It is ignored by Git.
