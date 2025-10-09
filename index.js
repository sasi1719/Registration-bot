require("dotenv").config();
const fs = require("fs");
const path = require("path");
const instagram = require("instagram-scraping"); // npm install instagram-scraping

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

        if (allData.length === 0)
          return interaction.reply({ content: "No squads registered yet.", ephemeral: true });

        let page = 0;
        const perPage = 5;
        const pages = Math.ceil(allData.length / perPage);

        const getEmbed = () => {
          const embed = new EmbedBuilder()
            .setTitle("📋 Registered Squads")
            .setColor("#F59E0B")
            .setFooter({ text: `Page ${page + 1} / ${pages}` });

          const slice = allData.slice(page * perPage, (page + 1) * perPage);
          slice.forEach(t =>
            embed.addFields({
              name: `#${t.id} — ${t.squadName} [${t.mode}]`,
              value: `Leader: ${t.leader} • Status: ${t.status}`
            })
          );
          return embed;
        };

        const prev = new ButtonBuilder().setCustomId("prev_page").setLabel("◀").setStyle(ButtonStyle.Primary);
        const next = new ButtonBuilder().setCustomId("next_page").setLabel("▶").setStyle(ButtonStyle.Primary);
        const row = new ActionRowBuilder().addComponents(prev, next);

        const msg = await interaction.reply({ embeds: [getEmbed()], components: [row], ephemeral: true });
        const collector = msg.createMessageComponentCollector({ time: 60000 });

        collector.on("collect", async i => {
          if (i.customId === "next_page" && page < pages - 1) page++;
          else if (i.customId === "prev_page" && page > 0) page--;
          await i.update({ embeds: [getEmbed()], components: [row] });
        });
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
  new ActionRowBuilder().addComponents(
    new TextInputBuilder()
      .setCustomId("ig1")
      .setLabel("Instagram User 1")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
  ),
  new ActionRowBuilder().addComponents(
    new TextInputBuilder()
      .setCustomId("ig2")
      .setLabel("Instagram User 2")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
  ),
  new ActionRowBuilder().addComponents(
    new TextInputBuilder()
      .setCustomId("ig3")
      .setLabel("Instagram User 3")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
  ),
  new ActionRowBuilder().addComponents(
    new TextInputBuilder()
      .setCustomId("ig4")
      .setLabel("Instagram User 4")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
  )
);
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
      // Get Instagram usernames from 4 fields (create these fields in the modal)
const ig1 = interaction.fields.getTextInputValue("ig1");
const ig2 = interaction.fields.getTextInputValue("ig2");
const ig3 = interaction.fields.getTextInputValue("ig3");
const ig4 = interaction.fields.getTextInputValue("ig4");
const instagramUsers = [ig1, ig2, ig3, ig4];

const otherPlayers = interaction.fields
  .getTextInputValue("other_players")
  ?.split(",")
  .map(p => p.trim()) || [];
const players = [player1, player2, ...otherPlayers];

const team = {
  id,
  squadName,
  leader,
  players,
  instagramUsers,
  mode,
  discordId: interaction.user.id,
  discordTag: interaction.user.tag,
  status: "pending",
  time: new Date().toLocaleString()
};

// Save first
data.push(team);
writeData(data);

const embed = registrationEmbed(team);
await interaction.reply({ embeds: [embed], content: "✅ Registration submitted!", ephemeral: true });

try {
  await interaction.user.send({ content: "✅ Your registration has been received!", embeds: [embed] });
} catch { }

// --- Verification against mugiwara_.esp ---
const targetProfile = "mugiwara_.esp";
let allFollowing = true;

for (const username of instagramUsers) {
  try {
    const userData = await instagram.scrapeUserPage(username);
    const followers = userData.followedBy || []; // fallback if available
    if (!followers.includes(targetProfile)) {
      allFollowing = false;
      break;
    }
  } catch (err) {
    console.error(`Instagram check failed for ${username}:`, err);
    allFollowing = false;
    break;
  }
}

// Approve if all following
if (allFollowing) {
  team.status = "approved";
  writeData(data);

  const approvalEmbed = new EmbedBuilder()
    .setTitle("🎉 Verified and Approved")
    .setColor("#22C55E")
    .setDescription(`All Instagram accounts are following **${targetProfile}**! Registration approved ✅`)
    .setImage(cfg.BOT_BANNER);

  await interaction.user.send({ embeds: [approvalEmbed] });
} else {
  // Manual review
  const verifyChannel = client.channels.cache.get(cfg.VERIFICATION_CHANNEL_ID);
  const reviewEmbed = new EmbedBuilder()
    .setTitle("🧐 Manual Verification Needed")
    .setColor("#FACC15")
    .setDescription(
      `**User:** <@${interaction.user.id}>\n**Squad:** ${squadName}\n**Instagram accounts:** ${instagramUsers.join(", ")}`
    );

  await verifyChannel.send({ embeds: [reviewEmbed] });
  await interaction.followUp({ content: "⚠️ Couldn’t verify automatically. Sent for manual review.", ephemeral: true });
}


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
