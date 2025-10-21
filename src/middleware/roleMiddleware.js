// src/middleware/roleMiddleware.js
import { supabase } from "../config/supabaseClient.js";
import { forbidden, serverError } from "../utils/response.js";

export async function requireSeller(req, res, next) {
  try {
    const uid = req.user?.id;
    if (!uid) return forbidden(res, "No user");

    const { data: profile, error } = await supabase.from("profiles").select("id, role").eq("id", uid).single();

    if (error) {
      console.error("[requireSeller] select profile error:", error);
      return serverError(res, error);
    }
    if (!profile) {
      console.warn("[requireSeller] no profile for uid:", uid);
      return forbidden(res, "Profile not found");
    }
    if (!["seller", "admin"].includes(profile.role)) {
      console.warn("[requireSeller] role blocked:", profile.role);
      return forbidden(res, "Seller role required");
    }
    next();
  } catch (e) {
    console.error("[requireSeller] fail:", e);
    return serverError(res, e);
  }
}
