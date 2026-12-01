require("dotenv").config();
const { REST, Routes } = require("discord.js");
const commands = require("./src/commands");

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !CLIENT_ID) {
  console.error("Missing DISCORD_TOKEN or CLIENT_ID in your environment variables.");
  process.exit(1);
}

const rest = new REST({ version: "10" }).setToken(DISCORD_TOKEN);
(async () => {
  try {
    const route = GUILD_ID
      ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
      : Routes.applicationCommands(CLIENT_ID);
    await rest.put(route, { body: commands.map(command => command.toJSON()) });
    console.log(`Successfully deployed ${commands.length} Blueprint slash commands.`);
  } catch (error) {
    console.error("Command deployment failed:", error);
    process.exitCode = 1;
  }
})();
