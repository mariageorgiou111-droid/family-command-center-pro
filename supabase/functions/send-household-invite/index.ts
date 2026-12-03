import { createClient } from "npm:@supabase/supabase-js@2.49.8";

const origin = "https://fcc-pro-private-staging.pages.dev";
const project = "https://lytlyemzothzsmcbkgwx.supabase.co";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};
const reply = (status: number, error?: string) =>
  Response.json(error ? { error } : { sent: true }, { status, headers });

Deno.serve(async (request) => {
  if (request.headers.get("Origin") !== origin) return reply(403, "Origin not allowed.");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, "Method not allowed.");
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401, "Sign in first.");
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (url !== project || !anon || !secret) return reply(503, "Invitation email is unavailable.");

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
        !["member", "admin"].includes(role)) return reply(400, "Invalid email or role.");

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

    const redirect = new URL("/shared", origin);
    redirect.searchParams.set("join", invitation.invitation_token);
    const admin = createClient(url, secret, options);
    const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: redirect.href });
    if (!inviteError) return reply(200);

    if (["email_exists", "user_already_exists"].includes(inviteError.code ?? "")) {
      const delivery = createClient(url, anon, options);
      const { error: deliveryError } = await delivery.auth.signInWithOtp({
        email, options: { shouldCreateUser: false, emailRedirectTo: redirect.href },
      });
      if (!deliveryError) return reply(200);
    }

    const { error: revokeError } = await caller.rpc("revoke_household_invitation", {
      p_invitation_id: invitation.invitation_id,
    });
    return reply(502, revokeError ? "Email delivery failed. Revoke the pending invitation before retrying." :
      "Email delivery failed. Please try again later.");
  } catch {
    return reply(500, "Could not send the invitation. Check pending invitations before retrying.");
  }
});
