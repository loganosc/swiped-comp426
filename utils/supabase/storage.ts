/**
 * Helper file for uploading avatar images to Supabase Storage.
 *
 * Bucket: "avatars"
 */

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Upload a user's avatar image to the "avatars" bucket.
 * You are responsible for saving this path into `profiles.avatar_url`
 * (or whatever column you use) in your DB.
 */
export const uploadAvatarFileToSupabase = async (
  supabase: SupabaseClient,
  userId: string,
  file: File,
): Promise<string | null> => {
  // derive extension and unique filename
  const ext = file.name.split(".").pop();
  const fileName = `${Date.now()}.${ext}`;
  const filePath = `${userId}/${fileName}`;

  const { data, error } = await supabase.storage
    .from("avatars")
    .upload(filePath, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: "3600",
    });

  if (error) {
    console.error({
      code: "INTERNAL_SERVER_ERROR",
      message: `Failed to upload avatar to Supabase: ${error.message}`,
    });
    return null;
  }

  // data.path will be the same as filePath
  return data.path;
};

/**
 * Convenience helper to get a public URL for an avatar path.
 * Returns null if no path is provided.
 */
export const getAvatarPublicUrl = (
  supabase: SupabaseClient,
  avatarPath: string | null | undefined,
): string | null => {
  if (!avatarPath) return null;

  const { data } = supabase.storage.from("avatars").getPublicUrl(avatarPath);

  return data.publicUrl ?? null;
};
