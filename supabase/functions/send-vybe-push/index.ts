import { createClient } from "npm:@supabase/supabase-js@2";
import { importPKCS8, SignJWT } from "npm:jose@5";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-vybe-webhook-secret",
};

async function firebaseAccessToken(serviceAccount: Record<string, string>) {
  const key = await importPKCS8(serviceAccount.private_key.replace(/\\n/g, "\n"), "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/firebase.messaging" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(serviceAccount.client_email)
    .setSubject(serviceAccount.client_email)
    .setAudience(serviceAccount.token_uri || "https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);

  const response = await fetch(serviceAccount.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error_description || result.error || "Firebase OAuth failed");
  return result.access_token as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const expectedSecret = Deno.env.get("VYBE_PUSH_WEBHOOK_SECRET");
  if (!expectedSecret || req.headers.get("x-vybe-webhook-secret") !== expectedSecret) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const payload = await req.json();
    const message = payload.record;
    if (payload.type !== "INSERT" || payload.table !== "messages" || !message?.sender_id || !message?.receiver_id) {
      return Response.json({ ignored: true }, { headers: corsHeaders });
    }

    const serviceAccountText = Deno.env.get("FIREBASE_SERVICE_ACCOUNT");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!serviceAccountText || !supabaseUrl || !serviceRoleKey) {
      throw new Error("Missing server configuration secrets");
    }

    const serviceAccount = JSON.parse(serviceAccountText);
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const { data: devices, error } = await supabase
      .from("device_tokens")
      .select("token")
      .eq("user_id", message.receiver_id);
    if (error) throw error;
    if (!devices?.length) return Response.json({ sent: 0, reason: "No registered devices" }, { headers: corsHeaders });

    const accessToken = await firebaseAccessToken(serviceAccount);
    const bodyText = String(message.content || "Sent you a photo").trim().slice(0, 140);
    let sent = 0;
    const failures: string[] = [];

    for (const device of devices) {
      const response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token: device.token,
              notification: { title: "New message on VYBE", body: bodyText || "You received a new message." },
              data: { type: "message", sender_id: String(message.sender_id) },
              android: { priority: "high", notification: { channel_id: "vybe_messages", sound: "default" } },
            },
          }),
        },
      );
      if (response.ok) sent++;
      else {
        const details = await response.text();
        failures.push(details.slice(0, 250));
        if (response.status === 404 || response.status === 400 && details.includes("UNREGISTERED")) {
          await supabase.from("device_tokens").delete().eq("token", device.token);
        }
      }
    }

    return Response.json({ sent, failed: failures.length }, { headers: corsHeaders });
  } catch (error) {
    console.error("VYBE push error:", error);
    return Response.json({ error: error instanceof Error ? error.message : "Push failed" }, { status: 500, headers: corsHeaders });
  }
});
