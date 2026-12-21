import { AccessToken } from "livekit-server-sdk";

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

export default async function groupCallToken(request) {
  if (request.method !== "POST") return json(405, { error: "Use POST." });
  const base = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const livekitUrl = process.env.LIVEKIT_URL;
  const livekitKey = process.env.LIVEKIT_API_KEY;
  const livekitSecret = process.env.LIVEKIT_API_SECRET;
  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!base || !serviceKey || !livekitUrl || !livekitKey || !livekitSecret) {
    return json(503, { error: "Group calling is not configured on the server yet." });
  }
  if (!accessToken) return json(401, { error: "Sign in before joining a group call." });

  try {
    const authResponse = await fetch(base + "/auth/v1/user", {
      headers: { apikey: serviceKey, Authorization: "Bearer " + accessToken }
    });
    if (!authResponse.ok) return json(401, { error: "Your sign-in session has expired." });
    const user = await authResponse.json();
    const body = await request.json();
    const conversationId = body?.conversation_id;
    if (typeof conversationId !== "string" || !/^[0-9a-f-]{36}$/i.test(conversationId)) {
      return json(400, { error: "A valid group conversation is required." });
    }

    const headers = { apikey: serviceKey, Authorization: "Bearer " + serviceKey };
    const [conversationResponse, membershipResponse, profileResponse] = await Promise.all([
      fetch(base + "/rest/v1/conversations?id=eq." + encodeURIComponent(conversationId) + "&select=id,is_group", { headers }),
      fetch(base + "/rest/v1/conversation_members?conversation_id=eq." + encodeURIComponent(conversationId) + "&user_id=eq." + encodeURIComponent(user.id) + "&select=user_id", { headers }),
      fetch(base + "/rest/v1/profiles?id=eq." + encodeURIComponent(user.id) + "&select=nickname", { headers })
    ]);
    if (!conversationResponse.ok || !membershipResponse.ok || !profileResponse.ok) {
      throw new Error("Could not verify group membership.");
    }
    const [conversations, memberships, profiles] = await Promise.all([
      conversationResponse.json(), membershipResponse.json(), profileResponse.json()
    ]);
    if (!conversations[0]?.is_group || !memberships.length) {
      return json(403, { error: "Only current members of this group can join its call." });
    }

    const roomName = "dma26-group-" + conversationId;
    const nickname = profiles[0]?.nickname || "DMA 26 member";
    const token = new AccessToken(livekitKey, livekitSecret, {
      identity: user.id,
      name: nickname,
      ttl: "1h"
    });
    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true
    });
    return json(200, { serverUrl: livekitUrl, token: await token.toJwt(), roomName });
  } catch (error) {
    console.error("DMA 26 group call token error:", error.message);
    return json(500, { error: "Could not prepare the group call. Check server configuration." });
  }
}
