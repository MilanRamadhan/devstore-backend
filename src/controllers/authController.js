// src/controllers/authController.js
import { supabaseAnon, supabase } from "../config/supabaseClient.js";
import { ok, created, badRequest, serverError } from "../utils/response.js";

// helper timeout
function withTimeout(promise, ms = 8000, label = "supabase") {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error(`Timeout ${label} ${ms}ms`)), ms))]);
}

export async function register(req, res) {
  try {
    console.log("[register] body:", req.body);
    const { email, password, displayName, name } = req.body || {};
    const finalName = (displayName || name || (email ? email.split("@")[0] : "")).trim();

    if (!email || !password) return badRequest(res, "email & password required");

    console.log("[register] calling supabaseAnon.auth.signUp…");
    // ⬇️ CHANGED: pakai supabaseAnon untuk AUTH
    const { data, error } = await withTimeout(
      supabaseAnon.auth.signUp({
        email,
        password,
        options: { data: { display_name: finalName } },
      }),
      10000,
      "signUp"
    );
    if (error) {
      console.error("[register] signUp error:", error);
      return badRequest(res, error.message);
    }

    if (data?.user?.id) {
      console.log("[register] upserting profile…");
      // ⬇️ Tetap pakai service client untuk DB write
      const { error: perr } = await withTimeout(supabase.from("profiles").upsert({ id: data.user.id, display_name: finalName, email }, { onConflict: "id" }), 8000, "profiles.upsert");
      if (perr) console.error("[register] profile upsert error:", perr);
    }

    console.log("[register] done");
    return created(res, { user: data.user });
  } catch (e) {
    console.error("[register] fail:", e);
    return serverError(res, e);
  }
}

// login controller (ringkas + ambil role)
export async function login(req, res) {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return badRequest(res, "email & password required");

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return badRequest(res, error.message);

    // ambil profile/role
    const uid = data.user.id;
    const { data: profile } = await supabase.from("profiles").select("display_name, role").eq("id", uid).single();

    return ok(res, {
      user: {
        id: uid,
        email: data.user.email,
        display_name: profile?.display_name ?? data.user.user_metadata?.display_name,
        role: profile?.role ?? "buyer",
      },
      access_token: data.session?.access_token,
      refresh_token: data.session?.refresh_token,
      expires_at: data.session?.expires_at,
    });
  } catch (e) {
    return serverError(res, e);
  }
}

export async function me(req, res) {
  try {
    const userId = req.user.id;
    const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).single();
    return ok(res, { user: req.user, profile });
  } catch (e) {
    return serverError(res, e);
  }
}
