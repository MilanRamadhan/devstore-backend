// src/controllers/profileController.js
import { supabase } from "../config/supabaseClient.js";
import { ok, badRequest, serverError } from "../utils/response.js";

export async function getMyProfile(req, res) {
  try {
    const { data } = await supabase.from("profiles").select("*").eq("id", req.user.id).single();
    return ok(res, data || null);
  } catch (e) {
    return serverError(res, e);
  }
}

export async function updateMyProfile(req, res) {
  try {
    const { display_name, bio, website } = req.body || {};
    const patch = { display_name, bio, website };

    // buang undefined
    Object.keys(patch).forEach((k) => patch[k] === undefined && delete patch[k]);

    const { error } = await supabase.from("profiles").update(patch).eq("id", req.user.id);
    if (error) return badRequest(res, error.message);

    const { data } = await supabase.from("profiles").select("*").eq("id", req.user.id).single();
    return ok(res, data);
  } catch (e) {
    return serverError(res, e);
  }
}

export async function meProfile(req, res) {
  try {
    const { id } = req.user;
    const { data, error } = await supabase.from("profiles").select("id, email, display_name, role, store_name, bio, payout_bank, payout_account").eq("id", id).single();
    if (error) return serverError(res, error);
    return ok(res, data);
  } catch (e) {
    return serverError(res, e);
  }
}

export async function becomeSeller(req, res) {
  try {
    const userId = req.user.id;
    const { store_name, payout_bank, payout_account, bio } = req.body || {};

    // validasi ringan
    if (!store_name || !payout_bank || !payout_account) {
      return badRequest(res, "Lengkapi store_name, payout_bank, payout_account");
    }

    // update profile jadi seller
    const { data, error } = await supabase
      .from("profiles")
      .update({
        role: "seller",
        store_name,
        payout_bank,
        payout_account,
        ...(bio ? { bio } : {}),
      })
      .eq("id", userId)
      .select("id, role, store_name, payout_bank, payout_account")
      .single();

    if (error) return serverError(res, error);
    return ok(res, data);
  } catch (e) {
    return serverError(res, e);
  }
}

export async function applySeller(req, res) {
  try {
    const userId = req.user.id;
    const { store_name, payout_bank, payout_account, bio } = req.body || {};

    // validasi ringan
    if (!store_name || !payout_bank || !payout_account) {
      return badRequest(res, "Lengkapi store_name, payout_bank, payout_account");
    }

    console.log("📝 Apply seller request:", { userId, store_name });

    // Cek apakah user sudah seller
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", userId).single();

    if (profile?.role === "seller") {
      return badRequest(res, "Anda sudah menjadi seller");
    }

    // Cek apakah sudah pernah apply dan masih pending
    const { data: existingApp } = await supabase.from("seller_applications").select("id, status").eq("user_id", userId).in("status", ["pending", "approved"]).maybeSingle();

    if (existingApp) {
      if (existingApp.status === "pending") {
        return badRequest(res, "Aplikasi Anda masih dalam review");
      }
      if (existingApp.status === "approved") {
        return badRequest(res, "Aplikasi Anda sudah disetujui");
      }
    }

    // Insert aplikasi baru
    const insertData = {
      user_id: userId,
      store_name,
      payout_bank,
      payout_account,
      bio: bio || null,
      status: "pending",
    };

    console.log("📝 Inserting seller application:", insertData);

    const { data, error } = await supabase.from("seller_applications").insert([insertData]).select().single();

    if (error) {
      console.error("❌ Failed to insert seller application:", error);
      console.error("❌ Error details:", JSON.stringify(error, null, 2));

      // Check if it's a foreign key constraint error (profile doesn't exist)
      if (error.code === "23503" || error.message?.includes("foreign key")) {
        return serverError(res, {
          message: "Profile not found. Please logout and login again.",
          details: error.message,
        });
      }

      return serverError(res, {
        message: "Failed to create seller application",
        details: error.message,
      });
    }

    console.log("✅ Seller application created:", data.id);
    return ok(res, {
      message: "Aplikasi berhasil diajukan. Tunggu persetujuan admin.",
      application: data,
    });
  } catch (e) {
    console.error("💥 Apply seller error:", e);
    return serverError(res, e);
  }
}

export async function getMyApplication(req, res) {
  try {
    const userId = req.user.id;

    const { data, error } = await supabase.from("seller_applications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();

    if (error) return serverError(res, error);
    return ok(res, data);
  } catch (e) {
    return serverError(res, e);
  }
}

export async function getProfileById(req, res) {
  try {
    const { id } = req.params;

    const { data, error } = await supabase.from("profiles").select("id, email, display_name, role, store_name, bio, created_at").eq("id", id).single();

    if (error) return serverError(res, error);
    if (!data) return badRequest(res, "Profile not found");

    return ok(res, data);
  } catch (e) {
    return serverError(res, e);
  }
}
