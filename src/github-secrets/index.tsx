"use client";

import React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { useGithubRepoStore } from "@/src/github-secrets/store";
import { savePAT, loadPAT, clearPAT, hasSavedPAT } from "@/src/github-secrets/vault";

type Row = {
  id: string;
  name: string;
  value: string;
  type: "secret" | "variable";
};

export default function GithubSecretsTool() {
  const [pat, setPat] = React.useState("");
  const { owner, repo, owners, repos, setOwner, setRepo } = useGithubRepoStore();
  const [rows, setRows] = React.useState<Row[]>([
    { id: crypto.randomUUID(), name: "", value: "", type: "secret" },
  ]);
  const [savedAvailable, setSavedAvailable] = React.useState(false);

  function addRow() {
    setRows((r) => [...r, { id: crypto.randomUUID(), name: "", value: "", type: "secret" }]);
  }

  function removeRow(id: string) {
    setRows((r) => (r.length > 1 ? r.filter((x) => x.id !== id) : r));
  }

  async function onSubmit() {
    if (!pat) return toast.error("Provide a GitHub Personal Access Token (PAT)");
    if (!owner || !repo) return toast.error("Provide owner and repo");

    const headers: HeadersInit = { "Content-Type": "application/json", Authorization: `token ${pat}` };

    const tasks = rows.map(async (row) => {
      if (!row.name) throw new Error("Key name required");
      const body = JSON.stringify({ owner, repo, name: row.name, value: row.value });
      const url = row.type === "secret" ? "/api/github/secret" : "/api/github/variable";
      const res = await fetch(url, { method: "POST", headers, body });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || `Failed to set ${row.type} ${row.name}`);
      }
      return row.name;
    });

    toast.promise(Promise.all(tasks), {
      loading: "Updating...",
      success: (names) => `Updated: ${names.join(", ")}`,
      error: (e) => (e as Error).message,
    });
  }
  React.useEffect(() => {
    let mounted = true;
    hasSavedPAT().then((v) => mounted && setSavedAvailable(v));
    return () => {
      mounted = false;
    };
  }, []);

  async function onSavePAT() {
    try {
      if (!pat) return toast.error("Enter a PAT first");
      await savePAT(pat);
      setSavedAvailable(true);
      toast.success("Saved token locally");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to save token";
      toast.error(msg);
    }
  }

  async function onLoadPAT() {
    try {
      const t = await loadPAT();
      if (!t) return toast.error("No saved token found");
      setPat(t);
      toast.success("Loaded saved token");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to load token";
      toast.error(msg);
    }
  }

  async function onClearPAT() {
    await clearPAT();
    setSavedAvailable(false);
    toast.message("Cleared saved token");
  }

  // Parse .env-style text into {name, value} pairs
  function parseEnv(text: string): Array<{ name: string; value: string }> {
    const lines = text.split(/\r?\n/);
    const pairs: Array<{ name: string; value: string }> = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m) continue;
      let val = m[2];
      // Strip surrounding quotes if present
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      // Unescape common sequences
      val = val.replace(/\\n/g, "\n").replace(/\\r/g, "\r");
      pairs.push({ name: m[1], value: val });
    }
    return pairs;
  }

  // Handle bulk paste: auto-add .env pairs as Secrets
  function handlePasteEnv(e: React.ClipboardEvent) {
    const text = e.clipboardData.getData("text") || "";
    const pairs = parseEnv(text);
    const hasNewline = text.includes("\n");
    if (pairs.length >= 2 || (hasNewline && pairs.length >= 1)) {
      e.preventDefault();
      setRows((r) => {
        const byName = new Map(r.map((x) => [x.name, x] as const));
        let changed = false;
        const result = [...r];
        for (const p of pairs) {
          if (!p.name) continue;
          const existing = byName.get(p.name);
          if (existing) {
            if (existing.value !== p.value) {
              const idx = result.findIndex((x) => x.id === existing.id);
              result[idx] = { ...existing, value: p.value };
              changed = true;
            }
          } else {
            const row = { id: crypto.randomUUID(), name: p.name, value: p.value, type: "secret" as const };
            result.push(row);
            byName.set(p.name, row);
            changed = true;
          }
        }
        return changed ? result : r;
      });
      toast.success(`Added ${pairs.length} entr${pairs.length > 1 ? "ies" : "y"}`);
    }
  }

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">GitHub Secrets & Variables</h1>
        <p className="text-sm text-muted-foreground">Update repository Actions secrets or variables using a Personal Access Token (PAT).</p>
      </div>

      <div className="grid gap-4">
        <div className="grid gap-2">
          <Label>GitHub Token (PAT)</Label>
          <div className="flex flex-wrap gap-2">
            <Input className="min-w-[260px]" type="password" placeholder="ghp_..." value={pat} onChange={(e) => setPat(e.target.value)} />
            <Button variant="secondary" className="cursor-pointer" onClick={onSavePAT}>Save</Button>
            <Button variant="outline" className="cursor-pointer" onClick={onLoadPAT} disabled={!savedAvailable}>Load</Button>
            <Button variant="ghost" className="cursor-pointer" onClick={onClearPAT} disabled={!savedAvailable}>Clear</Button>
          </div>
          <p className="text-xs text-muted-foreground">
            When you click Save, your token is stored only on this device in your browser&apos;s IndexedDB, encrypted with Web Crypto (AES-GCM)
            using a non-extractable key. This protects the token at rest and makes it available only to this origin in this browser profile.
            For best security, keep this site trusted and Clear the saved token if you no longer need it.
          </p>
          {savedAvailable && (
            <p className="text-xs text-muted-foreground bg-green-500/10 p-2 rounded">A saved token is available on this device.</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="grid gap-2">
            <Label>Owner</Label>
            <div className="flex gap-2">
              <Input placeholder="octocat" value={owner} onChange={(e) => setOwner(e.target.value)} />
              <Select onValueChange={(v) => setOwner(v)}>
                <SelectTrigger className="w-[160px]"><SelectValue placeholder="Recent" /></SelectTrigger>
                <SelectContent>
                  {owners.length === 0 ? (
                    <SelectItem value="__no_recent__" disabled>No recent</SelectItem>
                  ) : (
                    owners.map((o) => (
                      <SelectItem key={o} value={o}>{o}</SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-2">
            <Label>Repo</Label>
            <div className="flex gap-2">
              <Input placeholder="hello-world" value={repo} onChange={(e) => setRepo(e.target.value)} />
              <Select onValueChange={(v) => setRepo(v)}>
                <SelectTrigger className="w-[200px]"><SelectValue placeholder="Recent" /></SelectTrigger>
                <SelectContent>
                  {repos.length === 0 ? (
                    <SelectItem value="__no_recent__" disabled>No recent</SelectItem>
                  ) : (
                    repos.map((r) => (
                      <SelectItem key={r} value={r}>{r}</SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="grid gap-3">
          <div className="flex items-center justify-between">
            <Label className="text-base">Entries</Label>
            <Button size="sm" className="cursor-pointer" onClick={addRow}><Plus className="h-4 w-4 mr-1" /> Add</Button>
          </div>
          <p className="text-xs text-muted-foreground">Hint: Paste .env lines (KEY=VALUE) here to auto-add rows as Secrets.</p>
          <div className="space-y-3" onPaste={handlePasteEnv}>
            {rows.map((row) => (
              <div key={row.id} className="grid grid-cols-12 gap-2 items-start">
                <div className="col-span-3">
                  <Label className="sr-only">Name</Label>
                  <Input placeholder="KEY_NAME" value={row.name} onChange={(e) => setRows((r) => r.map((x) => x.id === row.id ? { ...x, name: e.target.value } : x))} />
                </div>
                <div className="col-span-7">
                  <Label className="sr-only">Value</Label>
                  <Input placeholder="value" value={row.value} onChange={(e) => setRows((r) => r.map((x) => x.id === row.id ? { ...x, value: e.target.value } : x))} />
                </div>
                <div className="col-span-2 flex gap-2">
                  <Select value={row.type} onValueChange={(v: "secret" | "variable") => setRows((r) => r.map((x) => x.id === row.id ? { ...x, type: v } : x))}>
                    <SelectTrigger className="w-[120px]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="secret">Secret</SelectItem>
                      <SelectItem value="variable">Variable</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="ghost" size="icon" onClick={() => removeRow(row.id)} disabled={rows.length === 1}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-center w-full">
          <Button className="w-full cursor-pointer" onClick={onSubmit}>Update GitHub Secrets & Variables</Button>
        </div>
      </div>
    </div>
  );
}
