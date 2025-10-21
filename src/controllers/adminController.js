// src/controllers/adminController.js
import { supabase } from "../config/supabaseClient.js";
import { ok, badRequest, notFound, serverError, forbidden } from "../utils/response.js";

// Middleware helper untuk cek admin (bisa dipindah ke middleware terpisah)
function requireAdmin(req, res, next) {
  const userRole = req.user?.role;
  if (userRole !== "admin") {
    return forbidden(res, "Admin access required");
  }
  next();
}

export async function listSellerApplications(req, res) {
  try {
    const { status } = req.query; // ?status=pending|approved|rejected

    let query = supabase.from("seller_applications").select("*, profiles(email, display_name)").order("created_at", { ascending: false });

    if (status) {
      query = query.eq("status", status);
    }

    const { data, error } = await query;

    if (error) return serverError(res, error);
    return ok(res, data || []);
  } catch (e) {
    return serverError(res, e);
  }
}

export async function approveSellerApplication(req, res) {
  try {
    const { id } = req.params;
    const { action } = req.body || {}; // "approve" | "reject"

    if (!["approve", "reject"].includes(action)) {
      return badRequest(res, "action must be 'approve' or 'reject'");
    }

    console.log(`📋 Admin ${action} seller application:`, id);

    // Get application data
    const { data: app, error: appError } = await supabase.from("seller_applications").select("*").eq("id", id).single();

    if (appError || !app) {
      return notFound(res, "Application not found");
    }

    if (app.status !== "pending") {
      return badRequest(res, `Application already ${app.status}`);
    }

    const newStatus = action === "approve" ? "approved" : "rejected";

    // Update application status
    const { error: updateAppError } = await supabase
      .from("seller_applications")
      .update({
        status: newStatus,
        reviewed_at: new Date().toISOString(),
        reviewed_by: req.user.id,
      })
      .eq("id", id);

    if (updateAppError) {
      console.error("❌ Failed to update application:", updateAppError);
      return serverError(res, updateAppError);
    }

    // If approved, update user profile to seller
    if (action === "approve") {
      const { error: profileError } = await supabase
        .from("profiles")
        .update({
          role: "seller",
          store_name: app.store_name,
          payout_bank: app.payout_bank,
          payout_account: app.payout_account,
          bio: app.bio,
        })
        .eq("id", app.user_id);

      if (profileError) {
        console.error("❌ Failed to update profile:", profileError);
        return serverError(res, profileError);
      }

      console.log("✅ User upgraded to seller:", app.user_id);
    }

    console.log(`✅ Application ${newStatus}:`, id);

    // Get updated application
    const { data: updated } = await supabase.from("seller_applications").select("*").eq("id", id).single();

    return ok(res, {
      message: `Application ${newStatus} successfully`,
      application: updated,
    });
  } catch (e) {
    console.error("💥 Approve seller error:", e);
    return serverError(res, e);
  }
}

export { requireAdmin };
