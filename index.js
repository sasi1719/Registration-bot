require("dotenv").config();
const fs = require("fs");
const path = require("path");
const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  StringSelectMenuBuilder,
  ActionRowBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  InteractionType,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const { registrationEmbed, adminTeamEmbed } = require("./embedBuilder");
const cfg = require("./config.json");

// Ensure data directory and file exist
const dataDir = path.join(__dirname, "data");
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
const DATA_FILE = path.join(dataDir, "registrations.json");
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, "[]", "utf8");

// Read/write helpers
function readData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch (err) {
    console.error("Error reading data file:", err);
    return [];
  }
}
function writeData(data) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.error("Error writing data file:", err);
  }
}

// Create client with required intents
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages]
});

// Bot ready
client.once("ready", () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  client.user.setActivity("🔥 Free Fire Tournament | /register", { type: "WATCHING" });
});

// Admin check
function isAdmin(member) {
  if (!member) return false;
  if (member.permissions.has("ManageGuild")) return true;
  return member.roles.cache.some(r => cfg.ADMIN_ROLE_IDS.includes(r.id));
}

// Interaction handler
client.on("interactionCreate", async interaction => {
  try {
    // Slash commands
    if (interaction.isChatInputCommand()) {
      const { commandName } = interaction;
      const allData = readData();

      // /register command
      if (commandName === "register") {
        const embed = new EmbedBuilder()
          .setColor("#FF8A00")
          .setTitle("🔥 Free Fire Tournament Registration")
          .setDescription("Select your tournament mode 👇")
          .setImage(cfg.BOT_BANNER);

        const select = new StringSelectMenuBuilder()
          .setCustomId("mode_select")
          .setPlaceholder("Choose Mode")
          .addOptions([
            { label: "Full Map", value: "full_map", emoji: "🏕" },
            { label: "Clash Squad", value: "clash_squad", emoji: "⚔️" }
          ]);

        await interaction.reply({
          embeds: [embed],
          components: [new ActionRowBuilder().addComponents(select)],
          ephemeral: true
        });
      }

      // /list command
if (commandName === "list") {
  if (!isAdmin(interaction.member))
    return interaction.reply({ content: "You’re not an admin.", ephemeral: true });

  const allData = readData();
  if (allData.length === 0)
    return interaction.reply({ content: "No squads registered yet.", ephemeral: true });

  let page = 0;
  const perPage = 1; // Show one team per page for clearer approval UI
  const pages = Math.ceil(allData.length / perPage);

  const getEmbed = () => {
    const embed = new EmbedBuilder()
      .setTitle("📋 Registered Squads")
      .setColor("#F59E0B")
      .setFooter({ text: `Page ${page + 1} / ${pages}` });

    const team = allData[page];
    embed.setDescription(
      [
        `🏷️ **Team ID:** ${team.id}`,
        `🎯 **Squad Name:** ${team.squadName}`,
        `🗺️ **Mode:** ${team.mode}`,
        `👑 **Leader:** ${team.leader}`,
        `🎮 **Players:** ${team.players.join(", ") || "—"}`,
        `👤 **Registered by:** <@${team.discordId}> (${team.discordTag})`,
        `🧾 **Status:** ${team.status}`
      ].join("\n")
    );

    return embed;
  };

  // Navigation and Action Buttons
  const makeRow = () => {
    const prev = new ButtonBuilder().setCustomId("prev_page").setLabel("◀").setStyle(ButtonStyle.Primary).setDisabled(page === 0);
    const approve = new ButtonBuilder().setCustomId("approve_team").setLabel("✅ Approve").setStyle(ButtonStyle.Success);
    const reject = new ButtonBuilder().setCustomId("reject_team").setLabel("❌ Reject").setStyle(ButtonStyle.Danger);
    const next = new ButtonBuilder().setCustomId("next_page").setLabel("▶").setStyle(ButtonStyle.Primary).setDisabled(page >= pages - 1);
    return new ActionRowBuilder().addComponents(prev, approve, reject, next);
  };

  const msg = await interaction.reply({ embeds: [getEmbed()], components: [makeRow()], ephemeral: true });
  const collector = msg.createMessageComponentCollector({ time: 120000 });

  collector.on("collect", async i => {
    if (i.customId === "next_page" && page < pages - 1) page++;
    else if (i.customId === "prev_page" && page > 0) page--;
    else if (i.customId === "approve_team" || i.customId === "reject_team") {
      const team = allData[page];
      team.status = i.customId === "approve_team" ? "approved" : "rejected";
      writeData(allData);

      // Notify admin UI
      await i.reply({ content: `Team **${team.squadName}** has been ${team.status.toUpperCase()} ✅`, ephemeral: true });

      // Notify user via DM
      try {
        const user = await client.users.fetch(team.discordId);
        const embed = new EmbedBuilder()
          .setColor(team.status === "approved" ? "#22C55E" : "#EF4444")
          .setTitle(team.status === "approved" ? "🎉 Team Approved!" : "❌ Team Rejected")
          .setDescription(
            team.status === "approved"
              ? `Congratulations **${team.squadName}**! Your team has been **approved** for the ${team.mode} tournament!`
              : `Unfortunately, **${team.squadName}** was **not approved** for the tournament.\nPlease contact an admin for details.`
          )
          .setFooter({ text: "Chintu FF Tournament" })
          .setTimestamp()
          .setImage(cfg.BOT_BANNER);
        await user.send({ embeds: [embed] });
      } catch (err) {
        console.error("Failed to DM user:", err);
      }
    }

    await i.update({ embeds: [getEmbed()], components: [makeRow()] });
  });
}

// /listall command
if (commandName === "listall") {
  if (!isAdmin(interaction.member))
    return interaction.reply({ content: "You’re not an admin.", ephemeral: true });

  const allData = readData();

  if (allData.length === 0)
    return interaction.reply({ content: "No squads registered yet.", ephemeral: true });

  // Discord embed supports up to 6000 characters, so we’ll chunk if needed
  const embeds = [];
  let currentEmbed = new EmbedBuilder()
    .setTitle("📋 All Registered Squads — Free Fire Tournament")
    .setColor("#F59E0B")
    .setTimestamp();

  let currentLength = 0;

  for (const team of allData) {
    const fieldValue = [
      `🏷️ **ID:** ${team.id}`,
      `🎯 **Squad:** ${team.squadName}`,
      `🗺️ **Mode:** ${team.mode}`,
      `👑 **Leader:** ${team.leader}`,
      `🎮 **Players:** ${team.players.join(", ") || "—"}`,
      `👤 **Registered by:** <@${team.discordId}> (${team.discordTag})`,
      `🧾 **Status:** ${team.status}`,
      `🕒 **Time:** ${team.time}`
    ].join("\n");

    // Each embed can have max 25 fields or ~5000 chars
    if (currentEmbed.data.fields?.length >= 25 || currentLength + fieldValue.length > 5000) {
      embeds.push(currentEmbed);
      currentEmbed = new EmbedBuilder().setColor("#F59E0B").setTimestamp();
      currentLength = 0;
    }

    currentEmbed.addFields({ name: `#${team.id} — ${team.squadName}`, value: fieldValue });
    currentLength += fieldValue.length;
  }

  embeds.push(currentEmbed);

  await interaction.reply({ embeds, ephemeral: true });
}


      // /approve & /reject
      if (["approve", "reject"].includes(commandName)) {
        if (!isAdmin(interaction.member))
          return interaction.reply({ content: "Not authorized.", ephemeral: true });

        const id = interaction.options.getInteger("id");
        const data = readData();
        const team = data.find(t => t.id === id);
        if (!team) return interaction.reply({ content: "Team not found.", ephemeral: true });

        team.status = commandName === "approve" ? "approved" : "rejected";
        writeData(data);

        const embed = adminTeamEmbed(team);
        await interaction.reply({ embeds: [embed], ephemeral: true });

        try {
          const user = await client.users.fetch(team.discordId);

          if (commandName === "approve") {
            const approvalEmbed = new EmbedBuilder()
              .setTitle("🎉 Team Approved — Free Fire Tournament")
              .setColor("#22C55E")
              .setDescription(
                `Congratulations **${team.squadName}**!\n\nYour registration for the **${team.mode}** tournament has been approved ✅`
              )
              .addFields(
                { name: "Leader", value: team.leader, inline: true },
                { name: "Discord", value: team.discordTag, inline: true },
                { name: "Mode", value: team.mode, inline: true },
                { name: "Players", value: team.players.join(", ") || "—" }
              )
              .setImage(cfg.BOT_BANNER)
              .setFooter({ text: "Get ready for the matches — Chintu FF" })
              .setTimestamp();

            await user.send({ embeds: [approvalEmbed] });
          } else {
            const rejectionEmbed = new EmbedBuilder()
              .setTitle("❌ Team Rejected — Free Fire Tournament")
              .setColor("#EF4444")
              .setDescription(
                `Hi **${team.squadName}**, unfortunately your registration was not approved.\n\nPlease contact an admin if you believe this is a mistake.`
              )
              .setFooter({ text: "Chintu FF — Better luck next time!" })
              .setTimestamp()
              .setImage(cfg.BOT_BANNER);

            await user.send({ embeds: [rejectionEmbed] });
          }
        } catch (err) {
          console.error("Failed to DM user:", err);
        }
      }

      // /broadcast
      if (commandName === "broadcast") {
        if (!isAdmin(interaction.member))
          return interaction.reply({ content: "Not authorized.", ephemeral: true });

        const msg = interaction.options.getString("message");
        const data = readData();
        let success = 0;

        for (const t of data) {
          try {
            const user = await client.users.fetch(t.discordId);
            await user.send(`📣 ${msg}`);
            success++;
          } catch { }
        }

        interaction.reply({ content: `Broadcasted to ${success} users.`, ephemeral: true });
      }

      // /start placeholder
      if (commandName === "start") {
        if (!isAdmin(interaction.member))
          return interaction.reply({ content: "Not authorized.", ephemeral: true });

        interaction.reply({ content: "Tournament start logic placeholder.", ephemeral: true });
      }
    }

    // Mode select menu
    if (interaction.isStringSelectMenu() && interaction.customId === "mode_select") {
      const mode = interaction.values[0];
      const modal = new ModalBuilder()
        .setCustomId(`register_modal_${mode}`)
        .setTitle(mode === "full_map" ? "Full Map Registration" : "Clash Squad Registration");

      // MAX 5 ActionRows
      modal.addComponents(
  new ActionRowBuilder().addComponents(
    new TextInputBuilder()
      .setCustomId("squad_name")
      .setLabel("Squad Name")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
  ),
  new ActionRowBuilder().addComponents(
    new TextInputBuilder()
      .setCustomId("leader")
      .setLabel("Squad Leader (Name + UID)")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
  ),
  new ActionRowBuilder().addComponents(
    new TextInputBuilder()
      .setCustomId("player1")
      .setLabel("Player 1 (Name + UID)")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
  ),
  new ActionRowBuilder().addComponents(
    new TextInputBuilder()
      .setCustomId("player2")
      .setLabel("Player 2 (Name + UID)")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
  ),
  new ActionRowBuilder().addComponents(
    new TextInputBuilder()
      .setCustomId("other_players")
      .setLabel("Player 3 & 4 (Name + UID, comma separated)")
      .setStyle(TextInputStyle.Short)
      .setRequired(false)
  )
);


      await interaction.showModal(modal);
    }

    // Modal submit
    if (interaction.type === InteractionType.ModalSubmit && interaction.customId.startsWith("register_modal_")) {
      const mode = interaction.customId.split("_")[2] === "full_map" ? "Full Map" : "Clash Squad";
      const squadName = interaction.fields.getTextInputValue("squad_name");
      const leader = interaction.fields.getTextInputValue("leader");
      const player1 = interaction.fields.getTextInputValue("player1");
      const player2 = interaction.fields.getTextInputValue("player2");
      const otherPlayers = interaction.fields
  .getTextInputValue("other_players")
  ?.split(",")
  .map(p => p.trim()) || [];
const players = [player1, player2, ...otherPlayers];


      const data = readData();
      const id = data.length ? data[data.length - 1].id + 1 : 1;

      const team = {
        id,
        squadName,
        leader,
        players,
        mode,
        discordId: interaction.user.id,
        discordTag: interaction.user.tag,
        status: "pending",
        time: new Date().toLocaleString()
      };

      data.push(team);
      writeData(data);

      const embed = registrationEmbed(team);
      await interaction.reply({ embeds: [embed], content: "✅ Registration submitted!", ephemeral: true });

      try {
        await interaction.user.send({ content: "✅ Your registration has been received!", embeds: [embed] });
      } catch { }
    }

  } catch (e) {
    console.error("Interaction Error:", e);
    if (!interaction.replied) interaction.reply({ content: "Error occurred.", ephemeral: true });
  }
});

// Login
client.login(process.env.TOKEN);