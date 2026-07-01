// Run this once to create your throwaway admin login and (optionally)
// register your test Discord server + mirror webhook so the dashboard
// has something to show:
//   npm run seed-admin
require("dotenv").config();
const bcrypt = require("bcryptjs");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL || "admin@example.com";
  const password = process.env.SEED_ADMIN_PASSWORD || "changeme123";
  const passwordHash = await bcrypt.hash(password, 10);

  const admin = await prisma.adminUser.upsert({
    where: { email },
    update: { passwordHash },
    create: { email, passwordHash },
  });
  console.log(`Admin user ready: ${admin.email} (password: ${password})`);

  const guildId = process.env.DISCORD_TEST_GUILD_ID;
  const mirrorWebhookUrl = process.env.DEFAULT_MIRROR_WEBHOOK_URL;

  if (guildId) {
    const guild = await prisma.connectedGuild.upsert({
      where: { guildId },
      update: { mirrorWebhookUrl },
      create: { guildId, guildName: "Test server", mirrorWebhookUrl },
    });
    console.log(`Connected guild ready: ${guild.guildId}`);
  } else {
    console.log("No DISCORD_TEST_GUILD_ID set — skipping guild connection.");
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
