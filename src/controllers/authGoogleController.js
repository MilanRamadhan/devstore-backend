// src/controllers/authGoogleController.js
import { supabaseAnon, supabase } from "../config/supabaseClient.js";
import { ok, badRequest, serverError } from "../utils/response.js";

/**
 * Endpoint untuk menginisiasi Google OAuth flow
 * Frontend akan redirect user ke URL yang dikembalikan
 */
export async function googleAuthUrl(req, res) {
  try {
    console.log("[googleAuthUrl] Starting Google OAuth flow...");

    const { data, error } = await Promise.race([
      supabaseAnon.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: process.env.GOOGLE_REDIRECT_URL || "http://localhost:3001/auth/callback",
        },
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Supabase timeout")), 10000)),
    ]);

    if (error) {
      console.error("[googleAuthUrl] error:", error);
      return badRequest(res, error.message);
    }

    console.log("[googleAuthUrl] Success, URL:", data?.url);
    return ok(res, { url: data.url });
  } catch (e) {
    console.error("[googleAuthUrl] fail:", e);
    return serverError(res, e.message || "Failed to initialize Google OAuth");
  }
}

/**
 * Endpoint untuk handle callback dari Google OAuth
 * Menerima code dan mengeksekusi token exchange
 */
export async function googleCallback(req, res) {
  try {
    const { code } = req.query;

    if (!code) {
      return badRequest(res, "Missing authorization code");
    }

    const { data, error } = await supabaseAnon.auth.exchangeCodeForSession(code);

    if (error) {
      console.error("[googleCallback] error:", error);
      return badRequest(res, error.message);
    }

    // Simpan/update profile di database
    if (data?.user?.id) {
      const displayName = data.user.user_metadata?.full_name || data.user.user_metadata?.name || data.user.email?.split("@")[0] || "User";

      const { error: perr } = await supabase.from("profiles").upsert(
        {
          id: data.user.id,
          display_name: displayName,
          email: data.user.email,
          avatar_url: data.user.user_metadata?.avatar_url,
        },
        { onConflict: "id" }
      );

      if (perr) console.error("[googleCallback] profile upsert error:", perr);
    }

    return ok(res, {
      user: data.user,
      access_token: data.session?.access_token,
      refresh_token: data.session?.refresh_token,
      expires_at: data.session?.expires_at,
    });
  } catch (e) {
    console.error("[googleCallback] fail:", e);
    return serverError(res, e);
  }
}
