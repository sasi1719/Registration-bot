require("dotenv").config();
const { REST, Routes, SlashCommandBuilder } = require("discord.js");

const commands = [
  new SlashCommandBuilder().setName("register").setDescription("Register your squad for the tournament."),
  new SlashCommandBuilder().setName("list").setDescription("List all registered squads (admin only)."),
  new SlashCommandBuilder().setName("listall").setDescription("List all registered squads (admin only)."),
  new SlashCommandBuilder().setName("approve").setDescription("Approve a squad").addIntegerOption(o => o.setName("id").setDescription("Squad ID").setRequired(true)),
  new SlashCommandBuilder().setName("reject").setDescription("Reject a squad").addIntegerOption(o => o.setName("id").setDescription("Squad ID").setRequired(true)),
  new SlashCommandBuilder().setName("broadcast").setDescription("Send a DM to all registered users").addStringOption(o => o.setName("message").setDescription("Message content").setRequired(true)),
  new SlashCommandBuilder().setName("start").setDescription("Start tournament (admin only).")
].map(cmd => cmd.toJSON());

const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);

(async () => {
  try {
    console.log("Deploying commands...");
    await rest.put(
  Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
  { body: commands }
);
    console.log("✅ Slash commands deployed.");
  } catch (err) {
    console.error(err);
  }
})();
