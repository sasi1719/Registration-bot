const { EmbedBuilder } = require("discord.js");
const cfg = require("./config.json");

function registrationEmbed({ squadName, mode, leader, players, discordTag }) {
  return new EmbedBuilder()
    .setTitle("🔥 Free Fire Tournament — Registration Received")
    .setColor("#FF8A00")
    .setDescription(`**Squad:** ${squadName}\n**Mode:** ${mode}\n**Leader:** ${leader}\n**Discord:** ${discordTag}`)
    .addFields({
      name: "Players",
      value: players.length
        ? players.map((p, i) => `**P${i + 1}:** ${p}`).join("\n")
        : "—"
    })
    .setImage(cfg.BOT_BANNER)
    .setFooter({ text: "Chintu FF — 2K Celebration" })
    .setTimestamp();
}

function adminTeamEmbed(team) {
  return new EmbedBuilder()
    .setTitle(`🧾 Team #${team.id} — ${team.squadName}`)
    .setColor(
      team.status === "approved"
        ? "#22C55E"
        : team.status === "rejected"
        ? "#EF4444"
        : "#F59E0B"
    )
    .addFields(
      { name: "Mode", value: team.mode, inline: true },
      { name: "Leader", value: team.leader, inline: true },
      { name: "Discord", value: team.discordTag, inline: true },
      { name: "Players", value: team.players.join(", ") || "—" },
      { name: "Status", value: team.status, inline: true },
      { name: "Registered", value: team.time, inline: true }
    )
    .setImage(cfg.BOT_BANNER)
    .setTimestamp();
}

module.exports = { registrationEmbed, adminTeamEmbed };
