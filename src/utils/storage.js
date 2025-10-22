// utils/storage.js
// Helper functions untuk Supabase Storage
import { supabase } from "../config/supabaseClient.js";

/**
 * Create signed URL untuk download file privat
 * @param {string} bucket - Nama bucket ('assets' atau 'deliverables')
 * @param {string} path - Path file di bucket
 * @param {number} expiresInSec - Durasi valid signed URL (detik)
 * @returns {Promise<string>} - Signed URL
 */
export async function createSignedUrl(bucket, path, expiresInSec = 900) {
  try {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresInSec);

    if (error) {
      console.error(`❌ Failed to create signed URL for ${bucket}/${path}:`, error);
      throw error;
    }

    console.log(`✅ Created signed URL for ${bucket}/${path} (expires in ${expiresInSec}s)`);
    return data.signedUrl;
  } catch (e) {
    console.error("💥 createSignedUrl error:", e);
    throw e;
  }
}

/**
 * Upload file ke storage bucket
 * @param {string} bucket - Nama bucket
 * @param {string} path - Path tujuan di bucket
 * @param {Buffer|Blob} fileData - Data file
 * @param {object} options - Options (contentType, upsert, etc)
 * @returns {Promise<object>} - Upload result
 */
export async function uploadFile(bucket, path, fileData, options = {}) {
  try {
    const { data, error } = await supabase.storage.from(bucket).upload(path, fileData, {
      contentType: options.contentType || "application/zip",
      upsert: options.upsert !== undefined ? options.upsert : true,
      ...options,
    });

    if (error) {
      console.error(`❌ Failed to upload to ${bucket}/${path}:`, error);
      throw error;
    }

    console.log(`✅ Uploaded file to ${bucket}/${path}`);
    return data;
  } catch (e) {
    console.error("💥 uploadFile error:", e);
    throw e;
  }
}

/**
 * Delete file dari storage
 * @param {string} bucket - Nama bucket
 * @param {string} path - Path file
 * @returns {Promise<object>}
 */
export async function deleteFile(bucket, path) {
  try {
    const { data, error } = await supabase.storage.from(bucket).remove([path]);

    if (error) {
      console.error(`❌ Failed to delete ${bucket}/${path}:`, error);
      throw error;
    }

    console.log(`✅ Deleted file ${bucket}/${path}`);
    return data;
  } catch (e) {
    console.error("💥 deleteFile error:", e);
    throw e;
  }
}

/**
 * List files dalam folder
 * @param {string} bucket - Nama bucket
 * @param {string} folder - Folder path
 * @returns {Promise<array>}
 */
export async function listFiles(bucket, folder = "") {
  try {
    const { data, error } = await supabase.storage.from(bucket).list(folder);

    if (error) {
      console.error(`❌ Failed to list files in ${bucket}/${folder}:`, error);
      throw error;
    }

    return data || [];
  } catch (e) {
    console.error("💥 listFiles error:", e);
    throw e;
  }
}

/**
 * Get public URL (untuk public buckets)
 * @param {string} bucket - Nama bucket
 * @param {string} path - Path file
 * @returns {string} - Public URL
 */
export function getPublicUrl(bucket, path) {
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

/**
 * Check if file exists
 * @param {string} bucket - Nama bucket
 * @param {string} path - Path file
 * @returns {Promise<boolean>}
 */
export async function fileExists(bucket, path) {
  try {
    const { data, error } = await supabase.storage.from(bucket).list(path.split("/").slice(0, -1).join("/"));

    if (error) return false;

    const filename = path.split("/").pop();
    return data.some((file) => file.name === filename);
  } catch (e) {
    return false;
  }
}

/**
 * Generate path untuk instant product asset
 * @param {string} productId - UUID product
 * @param {string} filename - Nama file (optional, default: release.zip)
 * @returns {string} - Path: products/{productId}/{filename}
 */
export function getInstantAssetPath(productId, filename = "release.zip") {
  return `products/${productId}/${filename}`;
}

/**
 * Generate path untuk custom deliverable
 * @param {string} orderItemId - UUID order item
 * @param {string} filename - Nama file
 * @returns {string} - Path: deliverables/{orderItemId}/{filename}
 */
export function getDeliverablePath(orderItemId, filename) {
  const timestamp = Date.now();
  const sanitized = filename.replace(/[^a-zA-Z0-9.-]/g, "_");
  return `deliverables/${orderItemId}/${timestamp}_${sanitized}`;
}

/**
 * Create buckets if not exists (run once saat setup)
 * @returns {Promise<void>}
 */
export async function initializeStorageBuckets() {
  try {
    // Check existing buckets
    const { data: buckets, error: listError } = await supabase.storage.listBuckets();

    if (listError) {
      console.error("❌ Failed to list buckets:", listError);
      return;
    }

    const bucketNames = buckets.map((b) => b.name);

    // Create 'assets' bucket (private) if not exists
    if (!bucketNames.includes("assets")) {
      const { error } = await supabase.storage.createBucket("assets", {
        public: false,
        fileSizeLimit: 1024 * 1024 * 500, // 500MB max
      });

      if (error) {
        console.error("❌ Failed to create 'assets' bucket:", error);
      } else {
        console.log("✅ Created 'assets' bucket");
      }
    }

    // Create 'deliverables' bucket (private) if not exists
    if (!bucketNames.includes("deliverables")) {
      const { error } = await supabase.storage.createBucket("deliverables", {
        public: false,
        fileSizeLimit: 1024 * 1024 * 500, // 500MB max
      });

      if (error) {
        console.error("❌ Failed to create 'deliverables' bucket:", error);
      } else {
        console.log("✅ Created 'deliverables' bucket");
      }
    }

    console.log("✅ Storage buckets initialized");
  } catch (e) {
    console.error("💥 initializeStorageBuckets error:", e);
  }
}
