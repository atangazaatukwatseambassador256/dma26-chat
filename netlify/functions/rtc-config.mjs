import { createHmac } from "node:crypto";

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

export default async function rtcConfig(request) {
  if (request.method !== "GET") return json(405, { error: "Use GET." });
  const base = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!base || !serviceKey || !accessToken) return json(401, { error: "Sign in to request call network settings." });

  try {
    const auth = await fetch(base + "/auth/v1/user", {
      headers: { apikey: serviceKey, Authorization: "Bearer " + accessToken }
    });
    if (!auth.ok) return json(401, { error: "Your sign-in session has expired." });
    const user = await auth.json();
    const iceServers = [
      { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }
    ];
    const urls = (process.env.TURN_URLS || "").split(",").map(value => value.trim()).filter(Boolean);
    const sharedSecret = process.env.TURN_SHARED_SECRET;
    if (urls.length && sharedSecret) {
      const expiry = Math.floor(Date.now() / 1000) + 3600;
      const username = expiry + ":" + user.id;
      const credential = createHmac("sha1", sharedSecret).update(username).digest("base64");
      iceServers.push({ urls, username, credential, credentialType: "password" });
    }
    return json(200, { iceServers, turnConfigured: iceServers.length > 1 });
  } catch (error) {
    console.error("DMA 26 RTC config error:", error.message);
    return json(500, { error: "Could not prepare call network settings." });
  }
}
