import { prisma } from "@/lib/db";
import LogoutButton from "./LogoutButton";
import ConfigEditor from "./ConfigEditor";

export const dynamic = "force-dynamic";

function StatusPill({ status }) {
  const map = {
    processed: "pill-good",
    received: "pill-warn",
    failed: "pill-bad",
  };
  return <span className={`pill ${map[status] || "pill-warn"}`}>{status}</span>;
}

function MirrorPill({ sent, error }) {
  if (sent) return <span className="pill pill-good">mirrored</span>;
  if (error) return <span className="pill pill-bad" title={error}>mirror failed</span>;
  return <span className="pill pill-warn">pending</span>;
}

export default async function DashboardPage() {
  const [interactions, guilds, configs] = await Promise.all([
    prisma.interaction.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.connectedGuild.findMany(),
    prisma.commandConfig.findMany({ where: { commandName: "report" } }),
  ]);

  const configByGuild = Object.fromEntries(configs.map((c) => [c.guildId, c.ruleJson]));

  return (
    <div className="page">
      <div className="header">
        <div>
          <h1>Command log</h1>
          <div className="sub">Live view of every interaction the bot has received</div>
        </div>
        <LogoutButton />
      </div>

      <div className="panel">
        <h2>Recent commands</h2>
        {interactions.length === 0 ? (
          <div className="empty">No commands received yet. Run a slash command in Discord to see it here.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Command</th>
                <th>User</th>
                <th>Guild</th>
                <th>Status</th>
                <th>Mirror</th>
                <th>Response</th>
              </tr>
            </thead>
            <tbody>
              {interactions.map((i) => (
                <tr key={i.id}>
                  <td>{new Date(i.createdAt).toLocaleString()}</td>
                  <td>/{i.commandName}</td>
                  <td>{i.username || i.userId}</td>
                  <td>{i.guildId}</td>
                  <td><StatusPill status={i.status} /></td>
                  <td><MirrorPill sent={i.mirrorSent} error={i.mirrorError} /></td>
                  <td>{i.responseText || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="panel">
        <h2>Command configuration</h2>
        {guilds.length === 0 ? (
          <div className="empty">
            No servers connected yet. Add a row to <code>ConnectedGuild</code> with your test server's
            guild ID and mirror webhook URL to configure it here.
          </div>
        ) : (
          guilds.map((g) => (
            <div key={g.id} style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 13, color: "var(--text-dim)", marginBottom: 6 }}>
                {g.guildName || g.guildId}
              </div>
              <ConfigEditor guildId={g.guildId} initialConfig={configByGuild[g.guildId]} />
            </div>
          ))
        )}
      </div>
    </div>
  );
}
