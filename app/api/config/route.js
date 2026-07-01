import { prisma } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/auth";

export async function POST(req) {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { guildId, commandName, ruleJson } = await req.json().catch(() => ({}));
  if (!guildId || !commandName) {
    return Response.json({ error: "guildId and commandName are required." }, { status: 400 });
  }

  const config = await prisma.commandConfig.upsert({
    where: { guildId_commandName: { guildId, commandName } },
    update: { ruleJson: ruleJson ?? {} },
    create: { guildId, commandName, ruleJson: ruleJson ?? {} },
  });

  return Response.json({ ok: true, config });
}