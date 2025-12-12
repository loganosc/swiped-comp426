/**
 * Settings Page
 * Allows users to manage their account settings, theme, and logout
 */

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/router";
import Image from "next/image";
import { useTheme } from "next-themes";
import type { GetServerSidePropsContext } from "next";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
// import { Input } from "@/components/ui/input";
import { createSupabaseServerClient } from "@/utils/supabase/clients/server-props";
import { createSupabaseComponentClient } from "@/utils/supabase/clients/component";
import { Sun, Moon, Monitor, LogOut, User, Mail } from "lucide-react";
import { api } from "@/utils/trpc/api";
import {
  uploadAvatarFileToSupabase,
  getAvatarPublicUrl,
} from "@/utils/supabase/storage";
import { showAlert } from "@/utils/alert";

export default function SettingsPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const supabase = useMemo(() => createSupabaseComponentClient(), []);
  const [loggingOut, setLoggingOut] = useState(false);

  const apiUtils = api.useUtils();
  const { mutateAsync: changeProfileImage } =
    api.profiles.changeProfileImage.useMutation();

  // Get user profile (includes avatarUrl) and email
  const { data: profile } = api.profiles.getMyProfile.useQuery();
  const [userEmail, setUserEmail] = useState<string | null>(null);

  // Avatar upload state
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState("No file chosen");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // avatarUrl in DB is already a full URL
  const avatarPublicUrl = profile?.avatarUrl ?? null;

  // Handle avatar upload
  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    try {
      setUploadError(null);
      const file = e.target.files?.[0];
      if (!file) {
        setSelectedFileName("No file chosen");
        return;
      }

      setSelectedFileName(file.name);
      setUploading(true);

      // 1. Get current user id (for storage path)
      const { data: authData, error: authError } =
        await supabase.auth.getUser();
      if (authError || !authData?.user) {
        throw new Error("You must be logged in to upload a profile photo.");
      }

      const userId = authData.user.id;

      // 2. Upload avatar using helper (returns storage path)
      const avatarPath = await uploadAvatarFileToSupabase(
        supabase,
        userId,
        file,
      );

      if (!avatarPath) {
        throw new Error("Failed to upload avatar");
      }

      // 3. Turn the storage path into a public URL
      const publicUrl = getAvatarPublicUrl(supabase, avatarPath);
      if (!publicUrl) {
        throw new Error("Failed to generate avatar URL");
      }

      // 4. Save the PUBLIC URL via tRPC (matches NewProfileImage schema)
      await changeProfileImage({ avatarUrl: publicUrl });

      // 5. Refresh cached profile so the new avatar shows up immediately
      await apiUtils.profiles.getMyProfile.invalidate();

      console.log("Avatar uploaded + profile updated:", publicUrl);
    } catch (err: unknown) {
      console.error("Upload failed:", err);

      if (err instanceof Error) {
        setUploadError(err.message);
      } else {
        setUploadError("Upload failed");
      }
    } finally {
      setUploading(false);
    }
  };

  // Get user email from Supabase
  useEffect(() => {
    let isMounted = true;

    const fetchEmail = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (isMounted) {
          setUserEmail(data?.user?.email ?? null);
        }
      } catch (error) {
        console.error("Failed to fetch user email", error);
        if (isMounted) {
          setUserEmail(null);
        }
      }
    };

    if (typeof window !== "undefined") {
      fetchEmail();
    }

    return () => {
      isMounted = false;
    };
  }, [supabase]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await supabase.auth.signOut();
      router.push("/login");
    } catch (error) {
      console.error(error);
      showAlert("There was an error logging out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  };

  const themeOptions = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  return (
    <div className="space-y-4 p-4 sm:space-y-6 sm:p-6">
      {/* Header */}
      <div>
        <h1 className="main-title">Settings</h1>
        <p className="subheader">
          Manage your account preferences and application settings
        </p>
      </div>

      <div className="max-w-2xl space-y-6">
        {/* Theme Settings */}
        <Card className="custom-card">
          <CardHeader>
            <CardTitle className="custom-card-title">Appearance</CardTitle>
            <CardDescription className="custom-card-description">
              Customize how Swiped looks on your device
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Theme</Label>
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {themeOptions.map((option) => {
                  const Icon = option.icon;
                  const isActive = theme === option.value;
                  return (
                    <button
                      key={option.value}
                      onClick={() => setTheme(option.value)}
                      className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 p-3 transition-colors sm:gap-2 sm:p-4 ${
                        isActive
                          ? "border-primary bg-primary/10"
                          : "border-border hover:border-primary/50 hover:bg-accent"
                      }`}
                    >
                      <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                      <span className="text-xs font-medium sm:text-sm">
                        {option.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Account Settings */}
        <Card className="custom-card">
          <CardHeader>
            <CardTitle className="custom-card-title">Account</CardTitle>
            <CardDescription className="custom-card-description">
              Your account information
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Account Info */}
            <div className="space-y-3">
              <div className="flex items-center gap-3 rounded-2xl border p-4">
                {/* Avatar or fallback icon */}
                <div className="bg-primary flex h-10 w-10 items-center justify-center overflow-hidden rounded-2xl">
                  {avatarPublicUrl ? (
                    <Image
                      src={avatarPublicUrl}
                      alt="Profile picture"
                      width={40}
                      height={40}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="text-primary-foreground h-5 w-5" />
                  )}
                </div>

                <div className="flex-1">
                  <p className="text-sm font-medium">
                    {profile?.displayName || "Loading..."}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    @{profile?.username || "..."}
                  </p>
                </div>
              </div>

              {userEmail && (
                <div className="flex items-center gap-3 rounded-2xl border p-4">
                  <Mail className="text-muted-foreground h-5 w-5" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">Email</p>
                    <p className="text-muted-foreground text-xs">{userEmail}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Profile picture upload */}
            <div className="space-y-2">
              <Label htmlFor="avatar-upload">Profile picture</Label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                <input
                  ref={fileInputRef}
                  id="avatar-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  disabled={uploading}
                  className="sr-only"
                />
                <Button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="rounded-2xl bg-[#2A81CA] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1569B0]"
                >
                  {uploading ? "Uploading..." : "Choose File"}
                </Button>
                <span className="text-muted-foreground text-sm">
                  {selectedFileName}
                </span>
              </div>
              {uploading && (
                <p className="text-muted-foreground text-xs">
                  Uploading profile picture…
                </p>
              )}
              {uploadError && (
                <p className="text-destructive text-xs">{uploadError}</p>
              )}
            </div>

            {/* Sign Out */}
            <div className="flex items-center justify-between rounded-2xl border p-4">
              <div className="space-y-1">
                <p className="text-sm font-medium">Sign Out</p>
                <p className="text-muted-foreground text-xs">
                  Log out of your Swiped account
                </p>
              </div>
              <Button
                variant="destructive"
                onClick={handleLogout}
                disabled={loggingOut}
                className="gap-2"
              >
                <LogOut className="h-4 w-4" />
                {loggingOut ? "Signing out..." : "Sign Out"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* About Section */}
        <Card className="custom-card">
          <CardHeader className="custom-card-header">
            <CardTitle className="custom-card-title">About</CardTitle>
            <CardDescription className="custom-card-description">
              Information about Swiped
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Version</span>
              <span className="font-medium">1.0.0</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Built for</span>
              <span className="font-medium">UNC-Chapel Hill</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export async function getServerSideProps(context: GetServerSidePropsContext) {
  const supabase = createSupabaseServerClient(context);
  const { data, error } = await supabase.auth.getUser();

  if (error || !data?.user) {
    return {
      redirect: {
        destination: "/login",
        permanent: false,
      },
    };
  }

  return { props: {} };
}
