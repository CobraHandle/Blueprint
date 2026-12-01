const {
  SlashCommandBuilder,
  ChannelType,
  PermissionFlagsBits
} = require("discord.js");

const commands = [
  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Configure Blueprint channels and staff role.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption(o => o.setName("ticket_category").setDescription("Category where ticket channels are created.").addChannelTypes(ChannelType.GuildCategory))
    .addChannelOption(o => o.setName("application_channel").setDescription("Channel where applications are sent.").addChannelTypes(ChannelType.GuildText))
    .addChannelOption(o => o.setName("welcome_channel").setDescription("Welcome announcement channel.").addChannelTypes(ChannelType.GuildText))
    .addChannelOption(o => o.setName("goodbye_channel").setDescription("Goodbye announcement channel.").addChannelTypes(ChannelType.GuildText))
    .addChannelOption(o => o.setName("boost_channel").setDescription("Server boost announcement channel.").addChannelTypes(ChannelType.GuildText))
    .addChannelOption(o => o.setName("log_channel").setDescription("Staff logs and ticket transcripts.").addChannelTypes(ChannelType.GuildText))
    .addRoleOption(o => o.setName("staff_role").setDescription("Role allowed to manage tickets and applications.")),

  new SlashCommandBuilder().setName("ticket-panel").setDescription("Post the ticket creation panel.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption(o => o.setName("channel").setDescription("Where to post the panel.").addChannelTypes(ChannelType.GuildText)),
  new SlashCommandBuilder().setName("application-panel").setDescription("Post the application panel.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption(o => o.setName("channel").setDescription("Where to post the panel.").addChannelTypes(ChannelType.GuildText)),
  new SlashCommandBuilder().setName("ticket-add").setDescription("Add a member to this ticket.")
    .addUserOption(o => o.setName("member").setDescription("Member to add.").setRequired(true)),
  new SlashCommandBuilder().setName("ticket-remove").setDescription("Remove a member from this ticket.")
    .addUserOption(o => o.setName("member").setDescription("Member to remove.").setRequired(true)),
  new SlashCommandBuilder().setName("ticket-close").setDescription("Close this ticket."),

  new SlashCommandBuilder().setName("application-status").setDescription("Check the status of your latest application."),
  new SlashCommandBuilder().setName("giveaway-start").setDescription("Start a giveaway.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(o => o.setName("prize").setDescription("What is being given away?").setRequired(true))
    .addIntegerOption(o => o.setName("minutes").setDescription("How long the giveaway runs.").setRequired(true).setMinValue(1).setMaxValue(10080))
    .addIntegerOption(o => o.setName("winners").setDescription("Number of winners.").setMinValue(1).setMaxValue(20)),
  new SlashCommandBuilder().setName("giveaway-end").setDescription("End a giveaway early.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(o => o.setName("message_id").setDescription("Giveaway message ID.").setRequired(true)),
  new SlashCommandBuilder().setName("giveaway-reroll").setDescription("Pick a new winner for a finished giveaway.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(o => o.setName("message_id").setDescription("Giveaway message ID.").setRequired(true)),

  new SlashCommandBuilder().setName("ban").setDescription("Ban a member.")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(o => o.setName("member").setDescription("Member to ban.").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason for the ban.")),
  new SlashCommandBuilder().setName("kick").setDescription("Kick a member.")
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(o => o.setName("member").setDescription("Member to kick.").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason for the kick.")),
  new SlashCommandBuilder().setName("timeout").setDescription("Timeout a member.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName("member").setDescription("Member to timeout.").setRequired(true))
    .addIntegerOption(o => o.setName("minutes").setDescription("Duration in minutes.").setRequired(true).setMinValue(1).setMaxValue(40320))
    .addStringOption(o => o.setName("reason").setDescription("Reason for the timeout.")),
  new SlashCommandBuilder().setName("untimeout").setDescription("Remove a member's timeout.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName("member").setDescription("Member to untimeout.").setRequired(true)),
  new SlashCommandBuilder().setName("warn").setDescription("Warn a member.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName("member").setDescription("Member to warn.").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason for the warning.").setRequired(true)),
  new SlashCommandBuilder().setName("warnings").setDescription("View a member's warnings.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName("member").setDescription("Member whose warnings to view.").setRequired(true)),
  new SlashCommandBuilder().setName("purge").setDescription("Delete recent messages.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(o => o.setName("amount").setDescription("Number of messages (1-100).").setRequired(true).setMinValue(1).setMaxValue(100)),
  new SlashCommandBuilder().setName("slowmode").setDescription("Set channel slowmode.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption(o => o.setName("seconds").setDescription("Seconds between messages (0-21600).").setRequired(true).setMinValue(0).setMaxValue(21600))
];

module.exports = commands;
