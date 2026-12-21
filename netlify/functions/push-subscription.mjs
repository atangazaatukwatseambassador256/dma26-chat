const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

export default async function pushSubscription(request) {
  if (!["POST", "DELETE"].includes(request.method)) return json(405, { error: "Use POST or DELETE." });
  const base = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!base || !serviceKey) return json(503, { error: "Push storage is not configured." });
  if (!accessToken) return json(401, { error: "Sign in first." });

  try {
    const auth = await fetch(base + "/auth/v1/user", {
      headers: { apikey: serviceKey, Authorization: "Bearer " + accessToken }
    });
    if (!auth.ok) return json(401, { error: "Your sign-in session has expired." });
    const user = await auth.json();
    const headers = {
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey,
      "content-type": "application/json"
    };
    const body = await request.json();
    const endpoint = body?.subscription?.endpoint || body?.endpoint;
    let endpointUrl;
    try { endpointUrl = new URL(endpoint); } catch (_) { return json(400, { error: "A valid HTTPS push endpoint is required." }); }
    const host = endpointUrl.hostname.toLowerCase();
    const allowedHost = host === "fcm.googleapis.com"
      || host === "web.push.apple.com"
      || host === "updates.push.services.mozilla.com"
      || host.endsWith(".push.services.mozilla.com")
      || host.endsWith(".notify.windows.com");
    if (endpointUrl.protocol !== "https:" || endpointUrl.port && endpointUrl.port !== "443"
      || endpointUrl.username || endpointUrl.password || endpointUrl.hash
      || endpointUrl.href.length > 4096 || !allowedHost) {
      return json(400, { error: "This browser push provider is not supported." });
    }

    if (request.method === "DELETE") {
      const query = new URLSearchParams({ user_id: "eq." + user.id, endpoint: "eq." + endpoint });
      const removed = await fetch(base + "/rest/v1/push_subscriptions?" + query, {
        method: "DELETE", headers: { ...headers, Prefer: "return=minimal" }
      });
      if (!removed.ok) throw new Error("Could not remove the push subscription.");
      return json(200, { saved: false });
    }

    const subscription = body.subscription;
    if (!subscription?.keys?.p256dh || !subscription?.keys?.auth) {
      return json(400, { error: "The browser push subscription is incomplete." });
    }
    const saved = await fetch(base + "/rest/v1/push_subscriptions?on_conflict=endpoint", {
      method: "POST",
      headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        user_id: user.id,
        endpoint,
        subscription,
        updated_at: new Date().toISOString()
      })
    });
    if (!saved.ok) throw new Error("Could not save the push subscription.");
    return json(200, { saved: true });
  } catch (error) {
    console.error("DMA 26 push subscription error:", error.message);
    return json(500, { error: "Could not save browser notification settings." });
  }
}
