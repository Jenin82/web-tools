// Next.js App Router route handler
// POST /api/github/secret with JSON: { owner, repo, name, value, token? }
import { NextRequest, NextResponse } from "next/server";
import { Octokit } from "@octokit/rest";
import sodium from "libsodium-wrappers";

// Ensure Node runtime so libsodium works properly
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const { owner, repo, name, value, token: tokenFromBody } = await req.json();

    if (!owner || !repo || !name || typeof value !== "string") {
      return NextResponse.json(
        { error: "owner, repo, name, value required" },
        { status: 400 }
      );
    }

    // Prefer PAT from Authorization header or body; fallback to env for local dev
    const authHeader = req.headers.get("authorization") || "";
    const tokenFromHeader = authHeader.replace(/^(token|bearer)\s+/i, "");
    const token = (tokenFromHeader || tokenFromBody || process.env.GITHUB_TOKEN || "").trim();
    if (!token) {
      return NextResponse.json(
        { error: "Missing GitHub token. Provide PAT in Authorization header or in request body as 'token'" },
        { status: 401 }
      );
    }

    const octokit = new Octokit({ auth: token });

    // 1) Get the repo public key
    const { data: pk } = await octokit.request(
      "GET /repos/{owner}/{repo}/actions/secrets/public-key",
      { owner, repo }
    );

    // 2) Encrypt the secret using libsodium sealed box
    await sodium.ready;
    const messageBytes = Buffer.from(value, "utf-8");
    const keyBytes = Buffer.from(pk.key, "base64");
    const encryptedBytes = sodium.crypto_box_seal(messageBytes, keyBytes);
    const encrypted_value = Buffer.from(encryptedBytes).toString("base64");

    // 3) Create/update the secret
    await octokit.request(
      "PUT /repos/{owner}/{repo}/actions/secrets/{secret_name}",
      {
        owner,
        repo,
        secret_name: name,
        encrypted_value,
        key_id: pk.key_id,
      }
    );

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    // Never log the secret! Only the error message.
    const hasNumberStatus = (x: unknown): x is { status: number } =>
      !!x && typeof (x as Record<string, unknown>).status === "number";
    const hasMessage = (x: unknown): x is { message: string } =>
      !!x && typeof (x as Record<string, unknown>).message === "string";

    const status = hasNumberStatus(err) ? err.status : 500;
    const message = hasMessage(err) ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status });
  }
}
