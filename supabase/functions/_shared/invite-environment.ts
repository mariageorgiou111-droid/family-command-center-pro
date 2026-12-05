const hostedOrigin = "https://fcc-pro-private-staging.pages.dev";
const hostedProject = "https://lytlyemzothzsmcbkgwx.supabase.co";

export function loopback(value: string | undefined, protocol = "http:"): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === protocol && url.hostname === "127.0.0.1" &&
      Boolean(url.port) && (protocol === "postgresql:" || (!url.username && !url.password));
  } catch {
    return false;
  }
}

export function inviteEnvironment() {
  const project = Deno.env.get("SUPABASE_URL");
  const mode = Deno.env.get("FCC_LOCAL_INVITES");
  if (mode === "1") {
    const origin = Deno.env.get("FCC_LOCAL_APP_ORIGIN");
    const mail = Deno.env.get("FCC_LOCAL_MAIL_URL");
    const database = Deno.env.get("SUPABASE_DB_URL");
    const httpOrigin = (value: string | undefined) => loopback(value) && new URL(value!).origin === value;
    if (origin && mail && project && httpOrigin(origin) && httpOrigin(mail) &&
        httpOrigin(project) && loopback(database, "postgresql:")) {
      return { origin, project, mail, local: true, valid: true };
    }
    return { origin: "", project, local: true, valid: false };
  }
  return { origin: hostedOrigin, project, local: false, valid: project === hostedProject };
}
