// src/controllers/adminController.js
import { supabase } from "../config/supabaseClient.js";
import { ok, badRequest, notFound, serverError, forbidden } from "../utils/response.js";

export async function getDashboardStats(req, res) {
  try {
    // Get counts for dashboard
    const [usersResult, productsResult, ordersResult, pendingAppsResult] = await Promise.all([
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("products").select("id", { count: "exact", head: true }),
      supabase.from("orders").select("id", { count: "exact", head: true }),
      supabase.from("seller_applications").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ]);

    // Get role distribution
    const { data: roleData } = await supabase.from("profiles").select("role");

    const roleCounts = {
      buyer: 0,
      seller: 0,
      admin: 0,
    };

    roleData?.forEach((profile) => {
      const role = profile.role || "buyer";
      roleCounts[role] = (roleCounts[role] || 0) + 1;
    });

    return ok(res, {
      totalUsers: usersResult.count || 0,
      totalProducts: productsResult.count || 0,
      totalOrders: ordersResult.count || 0,
      pendingApplications: pendingAppsResult.count || 0,
      roleCounts,
    });
  } catch (e) {
    console.error("💥 getDashboardStats error:", e);
    return serverError(res, e);
  }
}

export async function listSellerApplications(req, res) {
  try {
    const { status } = req.query; // ?status=pending|approved|rejected

    console.log("📋 [listSellerApplications] Fetching applications with status:", status);

    // First, try to get applications without JOIN
    let query = supabase.from("seller_applications").select("*").order("created_at", { ascending: false });

    if (status) {
      query = query.eq("status", status);
    }

    const { data: applications, error: appsError } = await query;

    if (appsError) {
      console.error("❌ [listSellerApplications] Database error:", appsError);
      console.error("❌ Error details:", {
        message: appsError.message,
        code: appsError.code,
        details: appsError.details,
        hint: appsError.hint,
      });
      return serverError(res, {
        message: "Failed to fetch seller applications",
        details: appsError.message,
      });
    }

    console.log(`✅ [listSellerApplications] Found ${applications?.length || 0} applications`);

    // Now fetch profile data for each application separately (more defensive)
    const enrichedApplications = await Promise.all(
      (applications || []).map(async (app) => {
        const { data: profile } = await supabase.from("profiles").select("id, email, display_name").eq("id", app.user_id).single();

        return {
          ...app,
          profiles: profile || null,
          user_email: profile?.email || "Unknown",
          user_name: profile?.display_name || "Unknown User",
        };
      })
    );

    console.log(`✅ [listSellerApplications] Enriched ${enrichedApplications.length} applications with profile data`);

    return ok(res, enrichedApplications);
  } catch (e) {
    console.error("💥 [listSellerApplications] Exception:", e);
    return serverError(res, {
      message: "Internal server error while fetching applications",
      details: e.message,
    });
  }
}

export async function approveSellerApplication(req, res) {
  try {
    const { id } = req.params;
    const { action } = req.body || {}; // "approve" | "reject"

    console.log(`📋 Admin ${action} seller application:`, id);
    console.log("📋 Request user:", req.user);

    if (!["approve", "reject"].includes(action)) {
      return badRequest(res, "action must be 'approve' or 'reject'");
    }

    // Get application data
    const { data: app, error: appError } = await supabase.from("seller_applications").select("*").eq("id", id).single();

    if (appError) {
      console.error("❌ Error fetching application:", appError);
      return serverError(res, appError);
    }

    if (!app) {
      console.error("❌ Application not found:", id);
      return notFound(res, "Application not found");
    }

    console.log("📋 Application found:", app);

    if (app.status !== "pending") {
      return badRequest(res, `Application already ${app.status}`);
    }

    const newStatus = action === "approve" ? "approved" : "rejected";

    // Update application status
    const updateData = {
      status: newStatus,
      reviewed_at: new Date().toISOString(),
    };

    // Only add reviewed_by if user exists
    if (req.user?.id) {
      updateData.reviewed_by = req.user.id;
    }

    console.log("📋 Updating application with:", updateData);

    const { error: updateAppError } = await supabase.from("seller_applications").update(updateData).eq("id", id);

    if (updateAppError) {
      console.error("❌ Failed to update application:", updateAppError);
      return serverError(res, updateAppError);
    }

    console.log("✅ Application status updated");

    // If approved, update user profile to seller
    if (action === "approve") {
      console.log("📋 Updating profile to seller for user:", app.user_id);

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

export async function listAllUsers(req, res) {
  try {
    const { role } = req.query; // ?role=buyer|seller|admin

    let query = supabase.from("profiles").select("*").order("created_at", { ascending: false });

    if (role) {
      query = query.eq("role", role);
    }

    const { data, error } = await query;

    if (error) return serverError(res, error);
    return ok(res, data || []);
  } catch (e) {
    console.error("💥 listAllUsers error:", e);
    return serverError(res, e);
  }
}

export async function listAllStores(req, res) {
  try {
    // Get all sellers with their products count
    const { data: sellers, error: sellerError } = await supabase.from("profiles").select("*").eq("role", "seller").order("created_at", { ascending: false });

    if (sellerError) return serverError(res, sellerError);

    // For each seller, get their products count
    const storesWithProducts = await Promise.all(
      sellers.map(async (seller) => {
        const { count } = await supabase.from("products").select("id", { count: "exact", head: true }).eq("seller_id", seller.id);

        return {
          ...seller,
          products_count: count || 0,
        };
      })
    );

    return ok(res, storesWithProducts);
  } catch (e) {
    console.error("💥 listAllStores error:", e);
    return serverError(res, e);
  }
}
