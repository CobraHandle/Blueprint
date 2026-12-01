require("dotenv").config();
const {
  Client, GatewayIntentBits, Partials, Events, EmbedBuilder, ActionRowBuilder,
  ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle,
  PermissionsBitField, AttachmentBuilder
} = require("discord.js");
const store = require("./store");
const commands = require("./commands");

if (!process.env.DISCORD_TOKEN) {
  console.error("DISCORD_TOKEN is missing. Add it to your hosting environment variables.");
  process.exit(1);
}

store.load();
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel, Partials.Message, Partials.GuildMember]
});
const timers = new Map();

const colors = { blue: 0x2589ff, green: 0x35c978, red: 0xe74c3c, gray: 0x5865f2 };
const embed = (title, description, color = colors.blue) =>
  new EmbedBuilder().setColor(color).setTitle(title).setDescription(description).setTimestamp();

function isStaff(interaction, data) {
  const manager = interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild);
  const roles = interaction.member?.roles;
  const hasStaffRole = data.config.staffRoleId &&
    (roles?.cache?.has(data.config.staffRoleId) ||
     (Array.isArray(roles) && roles.includes(data.config.staffRoleId)));
  return Boolean(manager || hasStaffRole);
}
function hasPermission(interaction, permission) {
  return Boolean(interaction.memberPermissions?.has(permission));
}
async function canModeratorActOn(interaction, target) {
  if (!target || target.id === interaction.guild.ownerId) return false;
  if (interaction.user.id === interaction.guild.ownerId) return true;
  const actor = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  return Boolean(actor?.roles?.highest && target.roles?.highest &&
    actor.roles.highest.comparePositionTo(target.roles.highest) > 0);
}
async function log(guild, data, message) {
  const channel = data.config.logChannelId && guild.channels.cache.get(data.config.logChannelId);
  if (channel && channel.isTextBased()) await channel.send({ embeds: [embed("Blueprint Log", message, colors.gray)] }).catch(() => {});
}
async function transcript(channel) {
  let before;
  const messages = [];
  for (let page = 0; page < 10; page++) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (!batch.size) break;
    messages.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }
  messages.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  const lines = messages.map(msg => {
    const body = msg.content || (msg.attachments.size ? "[attachment]" : "[embed or non-text message]");
    return `[${new Date(msg.createdTimestamp).toISOString()}] ${msg.author.tag}: ${body}`;
  });
  return new AttachmentBuilder(Buffer.from(lines.join("\n") || "No messages.", "utf8"), { name: `${channel.id}-transcript.txt` });
}
async function finishTicket(guild, ticket, channel) {
  const data = store.guild(guild.id);
  if (!channel) channel = guild.channels.cache.get(ticket.channelId);
  if (!channel) return;
  const logChannel = data.config.logChannelId && guild.channels.cache.get(data.config.logChannelId);
  if (logChannel && logChannel.isTextBased()) {
    try {
      const file = await transcript(channel);
      await logChannel.send({ embeds: [embed("Ticket Transcript", `Ticket: #${channel.name}\nOpened by: <@${ticket.ownerId}>\nClosed by: <@${ticket.closedBy || "unknown"}>`, colors.gray)], files: [file] });
    } catch (error) {
      console.error("Ticket transcript could not be archived:", error);
    }
  }
  try {
    await channel.delete("Ticket closed");
    delete data.tickets[channel.id];
    await store.save();
  } catch (error) {
    console.error("Ticket channel could not be deleted; keeping its record:", error);
  }
}
function scheduleTicketClose(guild, ticket) {
  if (timers.has(ticket.channelId)) clearTimeout(timers.get(ticket.channelId));
  const wait = Math.max(0, (ticket.closingAt || Date.now()) - Date.now());
  timers.set(ticket.channelId, setTimeout(async () => {
    timers.delete(ticket.channelId);
    await finishTicket(guild, ticket);
  }, Math.min(wait, 2147483647)));
}
async function endGiveaway(guild, giveaway) {
  const data = store.guild(guild.id);
  if (!giveaway || giveaway.ended) return;
  giveaway.ended = true;
  if (timers.has(giveaway.messageId)) clearTimeout(timers.get(giveaway.messageId));
  timers.delete(giveaway.messageId);
  const channel = guild.channels.cache.get(giveaway.channelId);
  const message = channel && await channel.messages.fetch(giveaway.messageId).catch(() => null);
  const entrants = [...new Set(giveaway.entries || [])];
  const winners = [];
  while (entrants.length && winners.length < giveaway.winnerCount) {
    winners.push(entrants.splice(require("node:crypto").randomInt(entrants.length), 1)[0]);
  }
  giveaway.winners = winners;
  await store.save();
  if (message) {
    await message.edit({ embeds: [embed("🎉 Giveaway ended", `**Prize:** ${giveaway.prize}\n**Winner(s):** ${winners.length ? winners.map(id => `<@${id}>`).join(", ") : "No valid entries"}`, colors.green)], components: [] }).catch(error => console.error("Could not update giveaway message:", error));
    await channel.send(winners.length ? `Congratulations ${winners.map(id => `<@${id}>`).join(", ")}! You won **${giveaway.prize}**!` : `The giveaway for **${giveaway.prize}** ended with no entries.`).catch(error => console.error("Could not announce giveaway winners:", error));
  }
}
function scheduleGiveaway(guild, giveaway) {
  if (timers.has(giveaway.messageId)) clearTimeout(timers.get(giveaway.messageId));
  const delay = Math.max(0, giveaway.endsAt - Date.now());
  timers.set(giveaway.messageId, setTimeout(() => endGiveaway(guild, giveaway), Math.min(delay, 2147483647)));
}

client.once(Events.ClientReady, async readyClient => {
  console.log(`Blueprint is online as ${readyClient.user.tag}`);
  for (const [guildId, data] of Object.entries(store.allGuilds())) {
    const guild = client.guilds.cache.get(guildId);
    if (!guild) continue;
    for (const ticket of Object.values(data.tickets || {})) if (ticket.closingAt) scheduleTicketClose(guild, ticket);
    for (const giveaway of Object.values(data.giveaways || {})) if (!giveaway.ended) scheduleGiveaway(guild, giveaway);
  }
});

client.on(Events.GuildMemberAdd, async member => {
  const data = store.guild(member.guild.id);
  const channel = data.config.welcomeChannelId && member.guild.channels.cache.get(data.config.welcomeChannelId);
  if (channel) await channel.send({ embeds: [embed("Welcome!", `Welcome to **${member.guild.name}**, <@${member.id}>! We're glad you're here.`)] }).catch(() => {});
});
client.on(Events.GuildMemberRemove, async member => {
  const data = store.guild(member.guild.id);
  const channel = data.config.goodbyeChannelId && member.guild.channels.cache.get(data.config.goodbyeChannelId);
  if (channel) await channel.send({ embeds: [embed("Goodbye", `**${member.user?.tag || "A member"}** has left the server.`, colors.gray)] }).catch(() => {});
});
client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
  if (oldMember.premiumSince || !newMember.premiumSince) return;
  const data = store.guild(newMember.guild.id);
  const channel = data.config.boostChannelId && newMember.guild.channels.cache.get(data.config.boostChannelId);
  if (channel) await channel.send({ embeds: [embed("🚀 Server Boost!", `Thank you <@${newMember.id}> for boosting **${newMember.guild.name}**!`, colors.green)] }).catch(() => {});
});

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isChatInputCommand()) {
      const { commandName, guild, member } = interaction;
      if (!guild) return interaction.reply({ content: "This command can only be used in a server.", ephemeral: true });
      const data = store.guild(guild.id);
      const permissionRequirements = {
        setup: PermissionsBitField.Flags.ManageGuild,
        "ticket-panel": PermissionsBitField.Flags.ManageGuild,
        "application-panel": PermissionsBitField.Flags.ManageGuild,
        "giveaway-start": PermissionsBitField.Flags.ManageGuild,
        "giveaway-end": PermissionsBitField.Flags.ManageGuild,
        "giveaway-reroll": PermissionsBitField.Flags.ManageGuild,
        ban: PermissionsBitField.Flags.BanMembers,
        kick: PermissionsBitField.Flags.KickMembers,
        timeout: PermissionsBitField.Flags.ModerateMembers,
        untimeout: PermissionsBitField.Flags.ModerateMembers,
        warn: PermissionsBitField.Flags.ModerateMembers,
        warnings: PermissionsBitField.Flags.ModerateMembers,
        purge: PermissionsBitField.Flags.ManageMessages,
        slowmode: PermissionsBitField.Flags.ManageChannels
      };
      const requiredPermission = permissionRequirements[commandName];
      if (requiredPermission && !hasPermission(interaction, requiredPermission)) {
        return interaction.reply({ content: "You don't have the Discord permission required to use this command.", ephemeral: true });
      }

      if (commandName === "setup") {
        const fields = ["ticket_category", "application_channel", "welcome_channel", "goodbye_channel", "boost_channel", "log_channel"];
        const keys = ["ticketCategoryId", "applicationChannelId", "welcomeChannelId", "goodbyeChannelId", "boostChannelId", "logChannelId"];
        fields.forEach((field, i) => { const value = interaction.options.getChannel(field); if (value) data.config[keys[i]] = value.id; });
        const role = interaction.options.getRole("staff_role");
        if (role) data.config.staffRoleId = role.id;
        await store.save();
        return interaction.reply({ embeds: [embed("Setup saved", "Blueprint's server configuration has been updated.", colors.green)], ephemeral: true });
      }

      if (commandName === "ticket-panel") {
        const channel = interaction.options.getChannel("channel") || interaction.channel;
        const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("ticket:create").setLabel("Create a ticket").setStyle(ButtonStyle.Primary).setEmoji("🎫"));
        await channel.send({ embeds: [embed("Support Center", "Need help? Press the button below to open a private support ticket.")], components: [row] });
        return interaction.reply({ content: "Ticket panel posted.", ephemeral: true });
      }
      if (commandName === "application-panel") {
        const channel = interaction.options.getChannel("channel") || interaction.channel;
        const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("application:open").setLabel("Apply now").setStyle(ButtonStyle.Success));
        await channel.send({ embeds: [embed("Applications", "Interested in joining our team? Press below to submit an application.")], components: [row] });
        return interaction.reply({ content: "Application panel posted.", ephemeral: true });
      }
      if (commandName === "ticket-add" || commandName === "ticket-remove") {
        const ticket = data.tickets[interaction.channelId];
        if (!ticket) return interaction.reply({ content: "This command must be used inside a Blueprint ticket.", ephemeral: true });
        if (!isStaff(interaction, data) && ticket.ownerId !== interaction.user.id) return interaction.reply({ content: "You cannot manage this ticket.", ephemeral: true });
        const user = interaction.options.getUser("member");
        const action = commandName === "ticket-add" ? "add" : "remove";
        try {
          await interaction.channel.permissionOverwrites.edit(user.id, action === "add" ? { ViewChannel: true, SendMessages: true, ReadMessageHistory: true } : { ViewChannel: false });
        } catch (error) {
          console.error(`Could not ${action} ticket member:`, error);
          return interaction.reply({ content: `I couldn't ${action} that member. Check my Manage Channels permission and the channel's permission overwrites.`, ephemeral: true });
        }
        return interaction.reply({ content: action === "add" ? `Added <@${user.id}> to this ticket.` : `Removed <@${user.id}> from this ticket.` });
      }
      if (commandName === "ticket-close") {
        const ticket = data.tickets[interaction.channelId];
        if (!ticket) return interaction.reply({ content: "This is not a tracked ticket.", ephemeral: true });
        if (!isStaff(interaction, data) && ticket.ownerId !== interaction.user.id) return interaction.reply({ content: "Only the ticket owner or staff can close this ticket.", ephemeral: true });
        ticket.closingAt = Date.now() + 10000;
        ticket.closedBy = interaction.user.id;
        await store.save();
        await interaction.reply("This ticket will close in **10 seconds**. Use the Reopen button to cancel.");
        scheduleTicketClose(guild, ticket);
        return;
      }

      if (commandName === "application-status") {
        const latest = Object.values(data.applications).filter(a => a.userId === interaction.user.id).sort((a,b) => b.createdAt-a.createdAt)[0];
        return interaction.reply({ content: latest ? `Your latest application status: **${latest.status}**.` : "You have not submitted an application in this server.", ephemeral: true });
      }

      if (commandName === "giveaway-start") {
        const prize = interaction.options.getString("prize", true);
        const minutes = interaction.options.getInteger("minutes", true);
        const winnerCount = interaction.options.getInteger("winners") || 1;
        const endAt = Date.now() + minutes * 60000;
        const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("giveaway:enter").setLabel("Enter giveaway").setStyle(ButtonStyle.Success).setEmoji("🎉"));
        const message = await interaction.channel.send({ embeds: [embed("🎉 Giveaway!", `**Prize:** ${prize}\n**Winners:** ${winnerCount}\n**Ends:** <t:${Math.floor(endAt/1000)}:R>\nPress below to enter!`)], components: [row] });
        data.giveaways[message.id] = { messageId: message.id, channelId: message.channelId, prize, winnerCount, endsAt: endAt, entries: [], ended: false };
        await store.save();
        scheduleGiveaway(guild, data.giveaways[message.id]);
        return interaction.reply({ content: `Giveaway started: ${message.url}`, ephemeral: true });
      }
      if (commandName === "giveaway-end" || commandName === "giveaway-reroll") {
        const messageId = interaction.options.getString("message_id", true);
        const giveaway = data.giveaways[messageId];
        if (!giveaway) return interaction.reply({ content: "I couldn't find that giveaway in my saved data.", ephemeral: true });
        if (commandName === "giveaway-end") {
          if (giveaway.ended) return interaction.reply({ content: "That giveaway has already ended.", ephemeral: true });
          await interaction.reply("Ending giveaway...");
          return endGiveaway(guild, giveaway);
        }
        if (!giveaway.ended) return interaction.reply({ content: "End the giveaway before rerolling.", ephemeral: true });
        const previousWinners = new Set(giveaway.winners || []);
        const entrants = [...new Set(giveaway.entries || [])].filter(id => !previousWinners.has(id));
        if (!entrants.length) return interaction.reply({ content: "There are no remaining entrants to select as a new winner.", ephemeral: true });
        const winner = entrants[require("node:crypto").randomInt(entrants.length)];
        giveaway.winners = [...(giveaway.winners || []), winner];
        await store.save();
        const channel = guild.channels.cache.get(giveaway.channelId);
        const giveawayMessage = channel && await channel.messages.fetch(giveaway.messageId).catch(() => null);
        if (giveawayMessage) {
          const winnerText = giveaway.winners.map(id => `<@${id}>`).join(", ");
          await giveawayMessage.edit({ embeds: [embed("🎉 Giveaway ended", `**Prize:** ${giveaway.prize}\n**Winner(s):** ${winnerText}`, colors.green)], components: [] }).catch(error => console.error("Could not update rerolled giveaway:", error));
        }
        if (channel) await channel.send(`🎉 Reroll winner: <@${winner}>! Prize: **${giveaway.prize}**`).catch(error => console.error("Could not announce reroll winner:", error));
        return interaction.reply({ content: `New winner selected: <@${winner}>.`, ephemeral: true });
      }

      const target = interaction.options.getMember("member");
      const targetUser = interaction.options.getUser("member");
      const reason = interaction.options.getString("reason") || "No reason provided.";
      if (["ban", "kick", "timeout", "untimeout", "warn", "warnings"].includes(commandName)) {
        if (targetUser && targetUser.id === interaction.user.id) return interaction.reply({ content: "You cannot use this action on yourself.", ephemeral: true });
        if (target && ["ban","kick","timeout","untimeout"].includes(commandName)) {
          if (!target.manageable || !(await canModeratorActOn(interaction, target))) {
            return interaction.reply({ content: "You or the bot cannot moderate that member because of role hierarchy or permissions.", ephemeral: true });
          }
        }
        if (commandName === "ban") {
          const banTarget = await guild.members.fetch(targetUser.id).catch(() => null);
          if (banTarget && (!banTarget.manageable || !(await canModeratorActOn(interaction, banTarget)))) {
            return interaction.reply({ content: "You or the bot cannot ban that member because of role hierarchy or permissions.", ephemeral: true });
          }
          await guild.members.ban(targetUser.id, { reason });
          await log(guild, data, `Banned <@${targetUser.id}>. Moderator: <@${interaction.user.id}>. Reason: ${reason}`);
          return interaction.reply(`Banned <@${targetUser.id}>. Reason: ${reason}`);
        }
        if (["kick", "timeout", "untimeout"].includes(commandName) && !target) return interaction.reply({ content: "That member is not in this server.", ephemeral: true });
        if (commandName === "kick") { await target.kick(reason); await log(guild, data, `Kicked <@${target.id}>. Moderator: <@${interaction.user.id}>. Reason: ${reason}`); return interaction.reply(`Kicked <@${target.id}>. Reason: ${reason}`); }
        if (commandName === "timeout") { const mins = interaction.options.getInteger("minutes", true); await target.timeout(mins * 60000, reason); await log(guild, data, `Timed out <@${target.id}> for ${mins} minutes. Reason: ${reason}`); return interaction.reply(`Timed out <@${target.id}> for ${mins} minutes.`); }
        if (commandName === "untimeout") { await target.timeout(null, "Timeout removed by moderator"); return interaction.reply(`Removed timeout from <@${target.id}>.`); }
        if (commandName === "warn") {
          const user = interaction.options.getUser("member", true);
          data.warnings[user.id] ||= [];
          data.warnings[user.id].push({ reason, moderatorId: interaction.user.id, at: Date.now() });
          await store.save();
          await log(guild, data, `Warned <@${user.id}>. Moderator: <@${interaction.user.id}>. Reason: ${reason}`);
          return interaction.reply(`Warned <@${user.id}>. Reason: ${reason}`);
        }
        if (commandName === "warnings") {
          const user = interaction.options.getUser("member", true);
          const list = data.warnings[user.id] || [];
          return interaction.reply({ content: list.length ? list.map((w,i) => `${i+1}. ${w.reason} — <@${w.moderatorId}>`).join("\n") : "No warnings found.", ephemeral: true });
        }
      }
      if (commandName === "purge") {
        const amount = interaction.options.getInteger("amount", true);
        const deleted = await interaction.channel.bulkDelete(amount, true);
        return interaction.reply({ content: `Deleted ${deleted.size} messages.`, ephemeral: true });
      }
      if (commandName === "slowmode") {
        const seconds = interaction.options.getInteger("seconds", true);
        await interaction.channel.setRateLimitPerUser(seconds);
        return interaction.reply(`Slowmode set to ${seconds} seconds.`);
      }
    }

    if (interaction.isButton()) {
      const data = store.guild(interaction.guildId);
      if (interaction.customId === "ticket:create") {
        const existing = Object.values(data.tickets).find(t => t.ownerId === interaction.user.id && !t.closingAt && interaction.guild.channels.cache.has(t.channelId));
        if (existing) return interaction.reply({ content: `You already have an open ticket: <#${existing.channelId}>`, ephemeral: true });
        const channel = await interaction.guild.channels.create({
          name: `ticket-${interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0,12) || "member"}`,
          type: 0,
          parent: data.config.ticketCategoryId || undefined,
          permissionOverwrites: [
            { id: interaction.guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
            { id: interaction.user.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.AttachFiles] },
            ...(data.config.staffRoleId ? [{ id: data.config.staffRoleId, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory] }] : []),
            { id: interaction.client.user.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ManageChannels, PermissionsBitField.Flags.ReadMessageHistory] }
          ]
        });
        data.tickets[channel.id] = { channelId: channel.id, ownerId: interaction.user.id, claimedBy: null, openedAt: Date.now() };
        await store.save();
        const controls = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("ticket:claim").setLabel("Claim").setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId("ticket:unclaim").setLabel("Unclaim").setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("ticket:close").setLabel("Close").setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId("ticket:reopen").setLabel("Reopen").setStyle(ButtonStyle.Success)
        );
        await channel.send({ content: `<@${interaction.user.id}> ${data.config.staffRoleId ? `<@&${data.config.staffRoleId}>` : ""}`, embeds: [embed("Ticket Created", "Please describe what you need help with. A staff member will be with you soon.")], components: [controls] });
        return interaction.reply({ content: `Your ticket has been created: <#${channel.id}>`, ephemeral: true });
      }
      if (interaction.customId.startsWith("ticket:")) {
        const ticket = data.tickets[interaction.channelId];
        if (!ticket) return interaction.reply({ content: "This ticket is no longer tracked.", ephemeral: true });
        if (interaction.customId === "ticket:reopen") {
          if (!isStaff(interaction, data) && ticket.ownerId !== interaction.user.id) return interaction.reply({ content: "Only the ticket owner or staff can reopen this ticket.", ephemeral: true });
          if (timers.has(ticket.channelId)) clearTimeout(timers.get(ticket.channelId));
          timers.delete(ticket.channelId);
          delete ticket.closingAt;
          delete ticket.closedBy;
          await store.save();
          return interaction.reply("Ticket closure cancelled. This ticket is open again.");
        }
        if (interaction.customId === "ticket:claim" || interaction.customId === "ticket:unclaim") {
          if (!isStaff(interaction, data)) return interaction.reply({ content: "Only staff can claim or unclaim tickets.", ephemeral: true });
          if (interaction.customId === "ticket:claim") {
            if (ticket.claimedBy && ticket.claimedBy !== interaction.user.id) return interaction.reply({ content: `Already claimed by <@${ticket.claimedBy}>.`, ephemeral: true });
            ticket.claimedBy = interaction.user.id;
            await store.save();
            return interaction.reply(`<@${interaction.user.id}> claimed this ticket.`);
          }
          if (ticket.claimedBy !== interaction.user.id && !interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild)) return interaction.reply({ content: "Only the staff member who claimed this ticket or a server manager can unclaim it.", ephemeral: true });
          ticket.claimedBy = null;
          await store.save();
          return interaction.reply("Ticket unclaimed.");
        }
        if (interaction.customId === "ticket:close") {
          if (!isStaff(interaction, data) && ticket.ownerId !== interaction.user.id) return interaction.reply({ content: "Only the ticket owner or staff can close this ticket.", ephemeral: true });
          ticket.closingAt = Date.now() + 10000;
          ticket.closedBy = interaction.user.id;
          await store.save();
          await interaction.reply("Ticket closing in **10 seconds**.");
          scheduleTicketClose(interaction.guild, ticket);
          return;
        }
      }
      if (interaction.customId === "application:open") {
        const modal = new ModalBuilder().setCustomId("application:submit").setTitle("Server Application");
        modal.addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("about").setLabel("Tell us about yourself").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000)),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("why").setLabel("Why do you want to join?").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000)),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("experience").setLabel("What experience do you have?").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000))
        );
        return interaction.showModal(modal);
      }
      if (interaction.customId.startsWith("application:")) {
        const app = Object.values(data.applications).find(a => a.messageId === interaction.message?.id);
        if (!app) return interaction.reply({ content: "Application record not found.", ephemeral: true });
        if (!isStaff(interaction, data)) return interaction.reply({ content: "Only staff can review applications.", ephemeral: true });
        const action = interaction.customId.split(":")[1];
        if (!["accepted", "denied", "interview"].includes(action)) return interaction.reply({ content: "Unknown application action.", ephemeral: true });
        if (app.status !== "pending" && !(app.status === "interview" && ["accepted", "denied"].includes(action))) {
          return interaction.reply({ content: `This application has already been reviewed as ${app.status}.`, ephemeral: true });
        }
        app.status = action;
        app.reviewedBy = interaction.user.id;
        app.reviewedAt = Date.now();
        await store.save();
        const statusColor = action === "accepted" ? colors.green : action === "denied" ? colors.red : colors.blue;
        await interaction.update({ embeds: [embed("Application " + action, `Applicant: <@${app.userId}>\nReviewed by: <@${interaction.user.id}>\n\n**About:** ${app.about}\n\n**Why join:** ${app.why}\n\n**Experience:** ${app.experience}`, statusColor)], components: action === "interview" ? interaction.message.components : [] });
        await interaction.guild.members.fetch(app.userId).then(m => m.send(`Your application in **${interaction.guild.name}** was **${action}**.`)).catch(() => {});
        return;
      }
      if (interaction.customId === "giveaway:enter") {
        const giveaway = data.giveaways[interaction.message.id];
        if (!giveaway || giveaway.ended) return interaction.reply({ content: "This giveaway has ended.", ephemeral: true });
        giveaway.entries ||= [];
        if (giveaway.entries.includes(interaction.user.id)) return interaction.reply({ content: "You're already entered!", ephemeral: true });
        giveaway.entries.push(interaction.user.id);
        await store.save();
        return interaction.reply({ content: "You're entered in the giveaway. Good luck!", ephemeral: true });
      }
    }

    if (interaction.isModalSubmit() && interaction.customId === "application:submit") {
      const data = store.guild(interaction.guildId);
      const appId = `${interaction.user.id}-${Date.now()}`;
      const app = {
        id: appId, userId: interaction.user.id, createdAt: Date.now(), status: "pending",
        about: interaction.fields.getTextInputValue("about"),
        why: interaction.fields.getTextInputValue("why"),
        experience: interaction.fields.getTextInputValue("experience")
      };
      const channel = data.config.applicationChannelId && interaction.guild.channels.cache.get(data.config.applicationChannelId);
      if (!channel) return interaction.reply({ content: "Applications are not configured yet. Ask a server administrator to run /setup.", ephemeral: true });
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("application:accepted").setLabel("Accept").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId("application:denied").setLabel("Deny").setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId("application:interview").setLabel("Interview").setStyle(ButtonStyle.Primary)
      );
      const message = await channel.send({ embeds: [embed("New Application", `Applicant: <@${app.userId}>\n\n**About:** ${app.about}\n\n**Why join:** ${app.why}\n\n**Experience:** ${app.experience}\n\nStatus: **Pending**`)], components: [row] });
      app.messageId = message.id;
      data.applications[appId] = app;
      await store.save();
      return interaction.reply({ content: "Your application has been submitted successfully!", ephemeral: true });
    }
  } catch (error) {
    console.error("Interaction error:", error);
    const message = "Something went wrong. Check the bot logs and verify its permissions.";
    if (interaction.deferred || interaction.replied) await interaction.followUp({ content: message, ephemeral: true }).catch(() => {});
    else await interaction.reply({ content: message, ephemeral: true }).catch(() => {});
  }
});

client.on(Events.Error, error => console.error("Discord client error:", error));
process.on("unhandledRejection", error => console.error("Unhandled rejection:", error));
client.login(process.env.DISCORD_TOKEN);
