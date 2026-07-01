// Run this once (and again any time you change command definitions):
//   npm run register-commands
// Registers commands to ONE guild (your test server), which makes them
// show up instantly — global commands can take up to an hour to propagate.
require("dotenv").config();

const APP_ID = process.env.DISCORD_APPLICATION_ID;
const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const GUILD_ID = process.env.DISCORD_TEST_GUILD_ID;

if (!APP_ID || !BOT_TOKEN || !GUILD_ID) {
  console.error(
    "Missing env vars. Need DISCORD_APPLICATION_ID, DISCORD_BOT_TOKEN, DISCORD_TEST_GUILD_ID in .env"
  );
  process.exit(1);
}

const commands = [
  {
    name: "report",
    description: "File a report",
    options: [
      {
        name: "text",
        description: "What's the report about?",
        type: 3, // STRING
        required: true,
      },
    ],
  },
  {
    name: "status",
    description: "Check whether the bot is online",
  },
];

async function main() {
  const url = `https://discord.com/api/v10/applications/${APP_ID}/guilds/${GUILD_ID}/commands`;
  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bot ${BOT_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
  });

  if (!res.ok) {
    console.error("Failed:", res.status, await res.text());
    process.exit(1);
  }

  const data = await res.json();
  console.log(`Registered ${data.length} commands to guild ${GUILD_ID}:`);
  data.forEach((c) => console.log(`  /${c.name} — ${c.description}`));
}

main();
