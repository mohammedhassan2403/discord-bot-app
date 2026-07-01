"use client";

import { useState } from "react";

// Lets the admin edit the simple rule for the /report command without
// touching code — this is the "configurable command rules in the UI"
// stretch goal. Kept intentionally simple: one keyword -> one flag label,
// per guild, per command.
export default function ConfigEditor({ guildId, initialConfig }) {
  const [flagKeyword, setFlagKeyword] = useState(initialConfig?.flagKeyword || "");
  const [flagLabel, setFlagLabel] = useState(initialConfig?.flagLabel || "High priority");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSave() {
    setSaving(true);
    setSaved(false);
    await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        guildId,
        commandName: "report",
        ruleJson: { flagKeyword, flagLabel },
      }),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div>
      <div className="config-row">
        <span style={{ color: "var(--text-dim)", width: 130 }}>/report flags if it contains</span>
        <input
          value={flagKeyword}
          onChange={(e) => setFlagKeyword(e.target.value)}
          placeholder="e.g. urgent"
        />
        <span style={{ color: "var(--text-dim)" }}>label it</span>
        <input
          value={flagLabel}
          onChange={(e) => setFlagLabel(e.target.value)}
          placeholder="High priority"
        />
        <button className="save-btn" onClick={handleSave} disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
        {saved && <span style={{ color: "var(--good)", fontSize: 12 }}>Saved</span>}
      </div>
    </div>
  );
}
