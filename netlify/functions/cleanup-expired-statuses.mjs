export const config = {
  schedule: "17 * * * *"
};

const json = (statusCode, payload) => new Response(JSON.stringify(payload), {
  status: statusCode,
  headers: { "content-type": "application/json; charset=utf-8" }
});

export default async function cleanupExpiredStatuses() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    console.error("Status cleanup requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables.");
    return json(500, { error: "Status cleanup is not configured." });
  }

  const base = supabaseUrl.replace(/\/$/, "");
  const headers = {
    apikey: serviceKey,
    Authorization: "Bearer " + serviceKey
  };

  try {
    const query = new URLSearchParams({
      select: "id,media_path",
      expires_at: "lte." + new Date().toISOString()
    });
    const expiredResponse = await fetch(base + "/rest/v1/statuses?" + query.toString(), {
      headers
    });

    if (!expiredResponse.ok) {
      throw new Error("Could not find expired statuses (HTTP " + expiredResponse.status + ").");
    }

    const expired = await expiredResponse.json();
    if (!Array.isArray(expired) || expired.length === 0) {
      return json(200, { removed: 0, message: "No expired statuses." });
    }

    let removed = 0;
    for (let offset = 0; offset < expired.length; offset += 100) {
      const batch = expired.slice(offset, offset + 100);
      const paths = batch.map(row => row.media_path).filter(Boolean);

      if (paths.length) {
        const mediaResponse = await fetch(base + "/storage/v1/object/status-media", {
          method: "DELETE",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({ prefixes: paths })
        });
        if (!mediaResponse.ok) {
          throw new Error("Could not remove expired status media (HTTP " + mediaResponse.status + ").");
        }
      }

      const ids = batch.map(row => row.id);
      const deleteQuery = new URLSearchParams({
        id: "in.(" + ids.join(",") + ")"
      });
      const deleteResponse = await fetch(base + "/rest/v1/statuses?" + deleteQuery.toString(), {
        method: "DELETE",
        headers: { ...headers, Prefer: "return=minimal" }
      });
      if (!deleteResponse.ok) {
        throw new Error("Could not delete expired status records (HTTP " + deleteResponse.status + ").");
      }
      removed += batch.length;
    }

    return json(200, { removed, message: "Expired statuses and their media were removed." });
  } catch (error) {
    console.error("DMA 26 status cleanup failed:", error.message);
    return json(500, { error: "Status cleanup failed. See Netlify function logs." });
  }
}
