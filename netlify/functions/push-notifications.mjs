import webpush from "web-push";

export const config = { schedule: "* * * * *" };

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8" }
});

export default async function sendPendingPushNotifications() {
  const base = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!base || !serviceKey || !publicKey || !privateKey || !subject) {
    console.error("Push sender requires Supabase service credentials and all VAPID settings.");
    return json(500, { error: "Push sender is not configured." });
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  const headers = { apikey: serviceKey, Authorization: "Bearer " + serviceKey };
  try {
    const pendingQuery = new URLSearchParams({
      select: "id,user_id,conversation_id,title,body,category",
      push_sent_at: "is.null",
      read_at: "is.null",
      created_at: "gte." + new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
      order: "created_at.asc",
      limit: "100"
    });
    const pendingResponse = await fetch(base + "/rest/v1/notifications?" + pendingQuery, { headers });
    if (!pendingResponse.ok) throw new Error("Could not load pending notifications.");
    const pending = await pendingResponse.json();
    let delivered = 0, expired = 0;
    for (const item of pending) {
      const subQuery = new URLSearchParams({
        select: "id,endpoint,subscription",
        user_id: "eq." + item.user_id
      });
      const subResponse = await fetch(base + "/rest/v1/push_subscriptions?" + subQuery, { headers });
      if (!subResponse.ok) throw new Error("Could not load push subscriptions.");
      const subscriptions = await subResponse.json();
      let retry = false;
      for (const row of subscriptions) {
        try {
          await webpush.sendNotification(row.subscription, JSON.stringify({
            title: "DMA 26 Chat",
            body: item.category === "calls" ? "A group call is waiting for you." : "You have a new message" + (item.title ? " from " + item.title : "") + " in DMA 26 Chat.",
            url: item.conversation_id
              ? "/chat.html?conversation=" + encodeURIComponent(item.conversation_id) + (item.body?.includes("video group call") ? "&joinCall=video" : item.body?.includes("group call") ? "&joinCall=audio" : "")
              : "/notifications.html"
          }), { TTL: 3600 });
          delivered++;
        } catch (error) {
          if (error.statusCode === 404 || error.statusCode === 410) {
            await fetch(base + "/rest/v1/push_subscriptions?id=eq." + encodeURIComponent(row.id), {
              method: "DELETE", headers: { ...headers, Prefer: "return=minimal" }
            });
            expired++;
          } else {
            retry = true;
            console.error("Temporary Web Push delivery failure:", error.statusCode || error.message);
          }
        }
      }
      if (!retry) {
        await fetch(base + "/rest/v1/notifications?id=eq." + encodeURIComponent(item.id), {
          method: "PATCH",
          headers: { ...headers, "content-type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ push_sent_at: new Date().toISOString() })
        });
      }
    }
    return json(200, { processed: pending.length, delivered, expired });
  } catch (error) {
    console.error("DMA 26 push sender failed:", error.message);
    return json(500, { error: "Push delivery failed. See Netlify function logs." });
  }
}
