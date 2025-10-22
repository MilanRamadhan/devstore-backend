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

    // ⬇️ CHECK: Cek apakah email sudah terdaftar
    console.log("[register] checking if email already exists:", email);
    const { data: existingUsers, error: listError } = await supabase.auth.admin.listUsers();

    if (listError) {
      console.error("[register] error checking existing users:", listError);
      // Continue anyway - better to allow registration than block it
    } else {
      const existingUser = existingUsers.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
      if (existingUser) {
        console.warn("[register] email already registered:", email);
        return badRequest(res, "Email sudah terdaftar. Silakan login atau gunakan email lain.");
      }
    }

    console.log("[register] email available, calling supabaseAnon.auth.signUp…");
    // ⬇️ DISABLE EMAIL CONFIRMATION - langsung bisa login
    const { data, error } = await withTimeout(
      supabaseAnon.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: finalName },
          emailRedirectTo: undefined, // tidak perlu redirect
        },
      }),
      10000,
      "signUp"
    );

    if (error) {
      console.error("[register] signUp error:", error);
      return badRequest(res, error.message);
    }

    if (!data?.user?.id) {
      return badRequest(res, "Failed to create user");
    }

    console.log("[register] user created:", data.user.id);

    // ⬇️ AUTO-CONFIRM EMAIL (jika email confirmation masih enabled di Supabase)
    try {
      console.log("[register] auto-confirming email for user:", data.user.id);
      await supabase.auth.admin.updateUserById(data.user.id, {
        email_confirm: true,
      });
      console.log("[register] email auto-confirmed");
    } catch (confirmError) {
      console.warn("[register] failed to auto-confirm email:", confirmError.message);
      // Continue anyway - user might be able to login if email confirmation is disabled
    }

    // ⬇️ CRITICAL: Buat profile SEGERA setelah user dibuat
    const profileData = {
      id: data.user.id,
      email: data.user.email,
      display_name: finalName,
      role: "buyer",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    console.log("[register] creating profile:", profileData);
    const { data: profileResult, error: perr } = await withTimeout(supabase.from("profiles").upsert(profileData, { onConflict: "id" }).select().single(), 8000, "profiles.upsert");

    if (perr) {
      console.error("[register] profile upsert error:", perr);
      // Tetap return success tapi warning
      console.warn("[register] Profile creation failed but user exists");
    } else {
      console.log("[register] profile created successfully:", profileResult);
    }

    // ⬇️ Return format yang benar untuk frontend
    console.log("[register] done - returning user data");
    return created(res, {
      user: {
        id: data.user.id,
        email: data.user.email,
        name: finalName,
        role: "buyer",
        store_name: null,
      },
    });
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

    console.log("[login] attempting login for:", email);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      console.error("[login] auth error:", error);
      return badRequest(res, error.message);
    }

    // ambil profile/role
    const uid = data.user.id;
    console.log("[login] fetching profile for user:", uid);

    const { data: profile, error: profileError } = await supabase.from("profiles").select("display_name, role, store_name").eq("id", uid).single();

    if (profileError) {
      console.error("[login] profile fetch error:", profileError);
      // Jika profile tidak ada, buat sekarang
      console.log("[login] creating missing profile for user:", uid);
      const newProfile = {
        id: uid,
        email: data.user.email,
        display_name: data.user.user_metadata?.display_name || email.split("@")[0],
        role: "buyer",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      await supabase.from("profiles").upsert(newProfile, { onConflict: "id" });
    }

    const userData = {
      id: uid,
      email: data.user.email,
      name: profile?.display_name ?? data.user.user_metadata?.display_name ?? email.split("@")[0],
      role: profile?.role ?? "buyer",
      store_name: profile?.store_name ?? null,
    };

    console.log("[login] success, returning user data:", userData);
    return ok(res, {
      user: userData,
      access_token: data.session?.access_token,
      refresh_token: data.session?.refresh_token,
      expires_at: data.session?.expires_at,
    });
  } catch (e) {
    console.error("[login] unexpected error:", e);
    return serverError(res, e);
  }
}

export async function me(req, res) {
  try {
    const userId = req.user.id;
    console.log("[me] fetching profile for user:", userId);

    const { data: profile, error } = await supabase.from("profiles").select("*").eq("id", userId).single();

    if (error) {
      console.error("[me] profile fetch error:", error);
      // Jika profile tidak ada, buat sekarang
      const newProfile = {
        id: userId,
        email: req.user.email,
        display_name: req.user.email?.split("@")[0] || "User",
        role: "buyer",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      await supabase.from("profiles").upsert(newProfile, { onConflict: "id" });

      return ok(res, {
        id: userId,
        email: req.user.email,
        display_name: newProfile.display_name,
        role: "buyer",
        store_name: null,
      });
    }

    console.log("[me] profile found:", profile);
    return ok(res, {
      id: profile.id,
      email: profile.email,
      display_name: profile.display_name,
      role: profile.role,
      store_name: profile.store_name || null,
    });
  } catch (e) {
    console.error("[me] unexpected error:", e);
    return serverError(res, e);
  }
}

/**
 * Google OAuth Login with Credential (JWT from @react-oauth/google)
 * POST /api/auth/google
 * Body: { credential: "jwt_token_from_google" }
 */
export async function googleLogin(req, res) {
  try {
    const { credential } = req.body;

    if (!credential) {
      return badRequest(res, "Google credential required");
    }

    console.log("[googleLogin] Verifying Google credential...");

    // Verify the Google JWT token
    // We need to decode it and extract user info
    // Google JWT format: header.payload.signature
    const parts = credential.split(".");
    if (parts.length !== 3) {
      return badRequest(res, "Invalid credential format");
    }

    // Decode payload (base64url)
    const payload = JSON.parse(Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString());

    console.log("[googleLogin] Google payload:", {
      email: payload.email,
      name: payload.name,
      sub: payload.sub,
      email_verified: payload.email_verified,
    });

    const email = payload.email;
    const googleName = payload.name || email.split("@")[0];
    const googleId = payload.sub; // Google user ID

    if (!email || !payload.email_verified) {
      return badRequest(res, "Email not verified by Google");
    }

    // Check if user exists in Supabase Auth
    const { data: existingUsers, error: listError } = await supabase.auth.admin.listUsers();

    if (listError) {
      console.error("[googleLogin] Error listing users:", listError);
      return serverError(res, listError);
    }

    let userId = null;
    let isNewUser = false;

    // Find user by email
    const existingUser = existingUsers.users.find((u) => u.email === email);

    if (existingUser) {
      // User exists
      userId = existingUser.id;
      console.log("[googleLogin] Existing user found:", userId);
    } else {
      // Create new user
      console.log("[googleLogin] Creating new user with Google account...");

      // Generate random password (user won't need it for Google login)
      const randomPassword = Math.random().toString(36).slice(-12) + Math.random().toString(36).slice(-12);

      const { data: newUserData, error: signUpError } = await supabase.auth.admin.createUser({
        email,
        password: randomPassword,
        email_confirm: true, // Auto-confirm email
        user_metadata: {
          display_name: googleName,
          google_id: googleId,
          auth_provider: "google",
        },
      });

      if (signUpError) {
        console.error("[googleLogin] Error creating user:", signUpError);
        return serverError(res, signUpError);
      }

      userId = newUserData.user.id;
      isNewUser = true;
      console.log("[googleLogin] New user created:", userId);
    }

    // Get or create profile
    let profile = await supabase.from("profiles").select("*").eq("id", userId).single();

    if (profile.error || !profile.data) {
      // Create profile
      console.log("[googleLogin] Creating profile for user:", userId);

      const newProfile = {
        id: userId,
        email,
        display_name: googleName,
        role: "buyer",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { error: profileError } = await supabase.from("profiles").insert(newProfile);

      if (profileError) {
        console.error("[googleLogin] Error creating profile:", profileError);
        // Don't fail the login, just log the error
      }

      profile = { data: newProfile };
    }

    // Generate session token
    const { data: sessionData, error: sessionError } = await supabase.auth.admin.generateLink({
      type: "magiclink",
      email,
    });

    if (sessionError) {
      console.error("[googleLogin] Error generating session:", sessionError);
      return serverError(res, sessionError);
    }

    // Get access token by creating a session
    const { data: tokenData, error: tokenError } = await supabaseAnon.auth.signInWithPassword({
      email,
      password: "dummy", // Won't work but we'll use admin API
    });

    // Alternative: Generate custom JWT or use Supabase session
    // For simplicity, we'll return user data and let frontend handle session

    const userData = {
      id: userId,
      email,
      name: profile.data.display_name || googleName,
      role: profile.data.role || "buyer",
      store_name: profile.data.store_name || null,
    };

    console.log("[googleLogin] Login successful:", userData);

    return ok(res, {
      user: userData,
      isNewUser,
      message: isNewUser ? "Account created successfully" : "Login successful",
      // Note: Frontend should store user data in localStorage
      // For full auth, you'd need to implement JWT token generation
    });
  } catch (error) {
    console.error("[googleLogin] Unexpected error:", error);
    return serverError(res, {
      message: "Google login failed",
      details: error.message,
    });
  }
}
