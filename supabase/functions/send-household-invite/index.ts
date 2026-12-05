import { createClient } from "npm:@supabase/supabase-js@2.49.8";

import { inviteEnvironment } from "../_shared/invite-environment.ts";

const environment = inviteEnvironment();
const { origin } = environment;
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};
const reply = (status: number, error?: string) =>
  Response.json(error ? { error } : { sent: true }, { status, headers });

Deno.serve(environment.local ? { hostname: "127.0.0.1", port: Number(Deno.env.get("FCC_LOCAL_EDGE_PORT")) } : {}, async (request) => {
  if (request.headers.get("Origin") !== origin) return reply(403, "Origin not allowed.");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, "Method not allowed.");
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401, "Sign in first.");
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const mailKey = Deno.env.get("FCC_BREVO_API_KEY");
  const sender = environment.local ? "invites@fcc.example.test" : Deno.env.get("FCC_INVITE_SENDER");
  if (!environment.valid || !url || !anon || (!environment.local && (!mailKey || !sender))) return reply(503, "Invitation email is unavailable.");

  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const caller = createClient(url, anon, { ...options, global: { headers: { Authorization: authorization } } });
  try {
    const { data: { user }, error: authError } = await caller.auth.getUser();
    if (authError || !user) return reply(401, "Sign in first.");
    const { data: membership, error: membershipError } = await caller.from("household_memberships")
      .select("household_id, role").eq("user_id", user.id).maybeSingle();
    if (membershipError || membership?.role !== "owner") return reply(403, "Household owner required.");

    const body = await request.json().catch(() => null);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const role = body?.role;
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !["member", "admin"].includes(role) || (environment.local && !email.endsWith(".test"))) return reply(400, "Invalid email or role.");

    // The existing RPC enforces scoping, duplicate checks and rate limits.
    const { data, error } = await caller.rpc("create_household_invitation", {
      p_household_id: membership.household_id,
      p_invited_email: email,
      p_role: role,
      p_expires_in: "7 days",
    });
    const invitation = data?.[0];
    if (error?.code === "23505") return reply(409, "A pending invitation or membership already exists. Revoke a pending invitation before sending again.");
    if (error || !invitation) return reply(400, "Could not create the household invitation.");

    const greek = body?.language === "el";
    const subject = greek ? "Πρόσκληση στο Family Command Center PRO" :
      "You’ve been invited to Family Command Center PRO";
    const linkLabel = greek ? "Ανοίξτε την πρόσκληση στο νοικοκυριό" : "Open household invitation";
    const redirect = new URL(environment.local ? "/shared.html" : "/shared", origin);
    if (greek) redirect.searchParams.set("lang", "el");
    else if (body?.language === "en") redirect.searchParams.set("lang", "en");
    redirect.hash = new URLSearchParams({ activate: invitation.invitation_token }).toString();
    const text = `${linkLabel}: ${redirect.href}`;
    const html = `<p><a href="${redirect.href}">${linkLabel}</a></p>`;
    const delivered = await fetch(environment.local ? `${environment.mail}/api/v1/send` :
      "https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: environment.local ? { "Content-Type": "application/json" } :
        { "api-key": mailKey!, "Content-Type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify(environment.local
        ? { From: { Email: sender, Name: "Family Command Center PRO" }, To: [{ Email: email }],
          Subject: subject, Text: text, HTML: html }
        : { sender: { email: sender, name: "Family Command Center PRO" }, to: [{ email }],
          subject, textContent: text, htmlContent: html }),
    }).then((response) => response.ok, () => false);
    if (delivered) return reply(200);

    const { error: revokeError } = await caller.rpc("revoke_household_invitation", {
      p_invitation_id: invitation.invitation_id,
    });
    return reply(502, revokeError ? "Email delivery failed. Revoke the pending invitation before retrying." :
      "Email delivery failed. Please try again later.");
  } catch {
    return reply(500, "Could not send the invitation. Check pending invitations before retrying.");
  }
});
