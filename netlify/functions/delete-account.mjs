const response = (statusCode, body) => new Response(JSON.stringify(body), {
  status: statusCode,
  headers: { "content-type": "application/json; charset=utf-8" }
});

const storagePath = value => {
  if (!value) return "";
  const markers = [
    "/storage/v1/object/public/profile-pictures/",
    "/storage/v1/object/sign/profile-pictures/"
  ];
  for (const marker of markers) {
    if (value.includes(marker)) return decodeURIComponent(value.split(marker).pop().split("?")[0]);
  }
  return value;
};

async function removeObjects(base, key, bucket, paths) {
  const unique = [...new Set(paths.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 100) {
    const result = await fetch(base + "/storage/v1/object/" + bucket, {
      method: "DELETE",
      headers: {
        apikey: key,
        Authorization: "Bearer " + key,
        "content-type": "application/json"
      },
      body: JSON.stringify({ prefixes: unique.slice(i, i + 100) })
    });
    if (!result.ok) throw new Error("Storage cleanup failed for " + bucket + " (HTTP " + result.status + ").");
  }
}

export default async function deleteAccount(request) {
  if (request.method !== "POST") return response(405, { error: "Use POST." });

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";

  if (!supabaseUrl || !serviceKey) return response(500, { error: "Account deletion is not configured on the server." });
  if (!accessToken) return response(401, { error: "Sign in again before deleting your account." });

  const base = supabaseUrl.replace(/\/$/, "");
  const adminHeaders = { apikey: serviceKey, Authorization: "Bearer " + serviceKey };

  try {
    const verify = await fetch(base + "/auth/v1/user", {
      headers: { apikey: serviceKey, Authorization: "Bearer " + accessToken }
    });
    if (!verify.ok) return response(401, { error: "Your sign-in session could not be verified. Sign in again." });
    const user = await verify.json();
    if (!user?.id) return response(401, { error: "No authenticated account was found." });

    const queryHeaders = adminHeaders;
    const readRows = async path => {
      const result = await fetch(base + path, { headers: queryHeaders });
      if (!result.ok) throw new Error("Could not prepare account data cleanup (HTTP " + result.status + ").");
      return result.json();
    };
    const [profiles, statuses, messages, adminGroups] = await Promise.all([
      readRows("/rest/v1/profiles?id=eq." + encodeURIComponent(user.id) + "&select=avatar_url"),
      readRows("/rest/v1/statuses?user_id=eq." + encodeURIComponent(user.id) + "&select=media_path"),
      readRows("/rest/v1/messages?sender_id=eq." + encodeURIComponent(user.id) + "&message_type=neq.text&select=content"),
      readRows("/rest/v1/group_admins?user_id=eq." + encodeURIComponent(user.id) + "&select=conversation_id")
    ]);

    const profilePaths = (profiles || []).map(row => storagePath(row.avatar_url)).filter(Boolean);
    const statusPaths = (statuses || []).map(row => row.media_path).filter(Boolean);
    const chatPaths = (messages || []).map(row => row.content).filter(value => typeof value === "string" && value.includes("/"));

    // Keep surviving groups manageable: transfer sole-admin groups to another
    // current member, and remove groups that would otherwise have no members.
    for (const group of adminGroups || []) {
      const conversationId = group.conversation_id;
      const otherAdmins = await readRows("/rest/v1/group_admins?conversation_id=eq." + encodeURIComponent(conversationId) + "&user_id=neq." + encodeURIComponent(user.id) + "&select=user_id&limit=1");
      if (otherAdmins.length) continue;
      const otherMembers = await readRows("/rest/v1/conversation_members?conversation_id=eq." + encodeURIComponent(conversationId) + "&user_id=neq." + encodeURIComponent(user.id) + "&select=user_id&limit=1");
      if (!otherMembers.length) {
        const removedGroup = await fetch(base + "/rest/v1/conversations?id=eq." + encodeURIComponent(conversationId), {
          method: "DELETE",
          headers: { ...adminHeaders, Prefer: "return=minimal" }
        });
        if (!removedGroup.ok) throw new Error("Could not clean up a group owned only by this account.");
      } else {
        const promoted = await fetch(base + "/rest/v1/group_admins", {
          method: "POST",
          headers: { ...adminHeaders, "content-type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" },
          body: JSON.stringify({ conversation_id: conversationId, user_id: otherMembers[0].user_id })
        });
        if (!promoted.ok) throw new Error("Could not transfer group administration before account deletion.");
      }
    }

    const deleted = await fetch(base + "/auth/v1/admin/users/" + encodeURIComponent(user.id), {
      method: "DELETE",
      headers: adminHeaders
    });
    if (!deleted.ok) {
      const detail = await deleted.text();
      console.error("Supabase account deletion failed:", deleted.status, detail.slice(0, 500));
      return response(500, { error: "Supabase could not delete this account. Your account has not been confirmed as deleted." });
    }

    const cleanupWarnings = [];
    for (const [bucket, paths] of [
      ["profile-pictures", profilePaths],
      ["status-media", statusPaths],
      ["chat-media", chatPaths]
    ]) {
      if (!paths.length) continue;
      try {
        await removeObjects(base, serviceKey, bucket, paths);
      } catch (error) {
        cleanupWarnings.push(bucket);
        console.error("Account media cleanup warning:", bucket, error.message);
      }
    }

    return response(200, {
      deleted: true,
      mediaCleanupWarnings: cleanupWarnings
    });
  } catch (error) {
    console.error("DMA 26 account deletion failed:", error.message);
    return response(500, { error: "Account deletion could not be completed. See Netlify function logs." });
  }
}
