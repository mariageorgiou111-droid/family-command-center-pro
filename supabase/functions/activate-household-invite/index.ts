import { createClient } from "npm:@supabase/supabase-js@2.49.8";
import postgres from "npm:postgres@3.4.7";

import { inviteEnvironment } from "../_shared/invite-environment.ts";

const environment = inviteEnvironment();
const { origin } = environment;
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  Vary: "Origin",
};
const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers });

const dbUrl = Deno.env.get("SUPABASE_DB_URL");
const db = environment.valid && dbUrl ? postgres(dbUrl, { prepare: false, max: 1, connect_timeout: 5, idle_timeout: 5 }) : null;

Deno.serve(environment.local ? { hostname: "127.0.0.1", port: Number(Deno.env.get("FCC_LOCAL_EDGE_PORT")) } : {}, async (request) => {
  if (request.headers.get("Origin") !== origin) return reply(403, { error: "Origin not allowed." });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, { error: "Method not allowed." });
  const url = Deno.env.get("SUPABASE_URL");
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!environment.valid || !url || !secret || !db) return reply(503, { error: "Activation unavailable." });

  const body = await request.json().catch(() => null);
  const token = body?.token;
  const password = body?.password;
  const language = environment.local && (body?.language === "en" || body?.language === "el")
    ? body.language : undefined;
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) {
    return reply(400, { error: "This invitation is unavailable." });
  }
  if (password !== undefined &&
      (typeof password !== "string" || Array.from(password).length < 12 ||
        new TextEncoder().encode(password).length > 72)) {
    return reply(400, { error: "Use at least 12 characters and at most 72 UTF-8 bytes." });
  }

  try {
    return await db.begin(async (transaction) => {
      await transaction`set local lock_timeout = '4s'`;
      await transaction`set local idle_in_transaction_session_timeout = '15s'`;
      const [invitation] = await transaction`
        SELECT id, household_id, invited_email::text as email, role, invited_by, expires_at
          FROM fcc_private.household_invitations
          WHERE token_hash = extensions.digest(convert_to(${token}, 'UTF8'), 'sha256')
            AND status = 'pending'
          FOR UPDATE
      `;
      if (!invitation) return reply(410, { error: "This invitation is unavailable." });
      const [{ current }] = await transaction`SELECT ${invitation.expires_at.toISOString()}::timestamptz > clock_timestamp() AS current`;
      if (!current) return reply(410, { error: "This invitation is unavailable." });

      // Existing accounts authenticate through the regular sign-in path.
      const [existing] = await transaction`SELECT 1 FROM auth.users WHERE lower(email) = lower(${invitation.email})`;
      if (existing) return reply(200, { signIn: true, email: invitation.email });
      if (password === undefined) return reply(200, { email: invitation.email });

      // Keep the invitation row locked through account creation and membership assignment.
      // Auth is create-only: duplicates cannot change an existing password.
      const admin = createClient(url, secret, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8000) }) },
      });
      const { data, error } = await admin.auth.admin.createUser({
        email: invitation.email, password, email_confirm: true,
        ...(language ? { user_metadata: { fcc_ui_language: language } } : {}),
      });
      if (error || !data.user) return reply(409, { error: "Activation could not finish. Verify the invitation again." });

      await transaction`
        INSERT INTO public.household_memberships (household_id, user_id, role, invited_by)
        VALUES (${invitation.household_id}, ${data.user.id}, ${invitation.role}, ${invitation.invited_by})
      `;
      await transaction`
        UPDATE fcc_private.household_invitations
           SET status = 'accepted', accepted_by = ${data.user.id}, accepted_at = clock_timestamp()
         WHERE id = ${invitation.id}
      `;
      return reply(200, { activated: true, email: invitation.email });
    });
  } catch {
    return reply(503, { error: "Activation could not finish. Verify the invitation again." });
  }
});
