const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

export default async function pushConfig(request) {
  if (request.method !== "GET") return json(405, { error: "Use GET." });
  const key = process.env.VAPID_PUBLIC_KEY;
  if (!key) return json(503, { error: "Browser push is not configured yet." });
  return json(200, { publicKey: key });
}
