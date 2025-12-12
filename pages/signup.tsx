/*
 * This is the signup page of the application, allowing users to register.
 */

import { useState, useRef, type ChangeEvent } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Image from "next/image";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSupabaseComponentClient } from "@/utils/supabase/clients/component";
import { api } from "@/utils/trpc/api";
import { showAlert } from "@/utils/alert";
import { AtSign, User } from "lucide-react";
import {
  uploadAvatarFileToSupabase,
  getAvatarPublicUrl,
} from "@/utils/supabase/storage";

export default function SignUpPage() {
  const apiUtils = api.useUtils();
  const router = useRouter();
  const supabase = createSupabaseComponentClient();

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string>("");

  // Profile picture state
  const [profilePicFile, setProfilePicFile] = useState<File | null>(null);
  const [profilePicPreview, setProfilePicPreview] = useState<string | null>(
    null,
  );

  // use mutateAsync so we can await it
  const { mutateAsync: handleNewUser } =
    api.profiles.handleNewUser.useMutation();
  const { mutateAsync: changeProfileImage } =
    api.profiles.changeProfileImage.useMutation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Handle profile picture selection
  const handleProfilePicChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProfilePicFile(file);
    setSelectedFileName(file.name);

    // Create preview URL
    const reader = new FileReader();
    reader.onloadend = () => {
      setProfilePicPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const signUp = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    // 1) Create Supabase auth user
    const { error } = await supabase.auth.signUp({
      email,
      password,
    });

    if (error) {
      setIsSubmitting(false);
      showAlert(error.message ?? "There was an error signing up.");
      return;
    }

    try {
      // 2) Create profile in your DB via tRPC
      await handleNewUser({ displayName: name, username: handle });

      // 3) If user selected a profile picture, upload it now
      if (profilePicFile) {
        try {
          const { data: authData } = await supabase.auth.getUser();
          if (authData?.user) {
            const userId = authData.user.id;

            // Upload to Supabase storage
            const avatarPath = await uploadAvatarFileToSupabase(
              supabase,
              userId,
              profilePicFile,
            );

            if (avatarPath) {
              // Get public URL
              const publicUrl = getAvatarPublicUrl(supabase, avatarPath);

              if (publicUrl) {
                // Update profile with avatar URL
                await changeProfileImage({ avatarUrl: publicUrl });
              }
            }
          }
        } catch (uploadError) {
          console.error("Failed to upload profile picture:", uploadError);
          // Continue anyway - account was created successfully
        }
      }

      // 4) Invalidate any cached profile data (optional but good)
      await apiUtils.invalidate();

      // 5) Redirect to home dashboard (index.tsx)
      router.push("/");
    } catch (e) {
      console.error(e);
      showAlert(
        "Your account was created, but we had trouble saving your profile. Try logging in.",
      );
      router.push("/login");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-secondary flex min-h-screen flex-col items-center justify-center gap-3 px-4 py-6 sm:gap-4 sm:p-8 md:p-10">
      {/* Logo + overview */}
      <div className="mb-4 flex flex-col items-center gap-2 sm:mb-6 sm:gap-3 md:mb-8">
        <Image
          src="/f01-screenshots/SWIPED.svg"
          alt="Swiped Logo"
          width={200}
          height={200}
          className="h-40 w-40 rounded-xl sm:h-52 sm:w-52 md:h-60 md:w-60"
        />

        <h1 className="text-accent-foreground px-4 text-center text-2xl font-bold tracking-tight sm:text-3xl md:text-4xl">
          Welcome to Swiped!
        </h1>
        <p className="text-accent-foreground max-w-xs px-4 text-center text-sm sm:max-w-md sm:text-base">
          Create your account to start buying and selling UNC dining swipes with
          other students.
        </p>
      </div>

      {/* Sign up card */}
      <div className="bg-card w-full max-w-sm rounded-xl border p-4 shadow-sm sm:max-w-md sm:p-5 md:p-6">
        <h2 className="mb-1 text-base font-semibold sm:text-lg md:text-xl">
          Create your account
        </h2>
        <p className="text-muted-foreground mb-3 text-xs sm:mb-4 sm:text-sm">
          Sign up to access your Swiped dashboard.
        </p>

        <div className="flex flex-col gap-3 sm:gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="email" className="text-sm">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="m@example.com"
              required
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="name" className="text-sm">
              Display Name
            </Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sample Name"
              required
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="username" className="text-sm">
              Username
            </Label>
            <div className="relative">
              <AtSign className="absolute top-2.5 left-2 h-4 w-4" />
              <Input
                id="username"
                className="pl-8"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="ramses"
                required
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="password" className="text-sm">
              Password
            </Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {/* Profile Picture Upload */}
          <div className="flex flex-col gap-2">
            <Label htmlFor="profile-pic" className="text-sm">
              Profile Picture (Optional)
            </Label>
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-4">
              {/* Avatar Preview */}
              <div className="bg-primary flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 sm:h-16 sm:w-16">
                {profilePicPreview ? (
                  <Image
                    src={profilePicPreview}
                    alt="Profile preview"
                    width={64}
                    height={64}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="text-primary-foreground h-8 w-8" />
                )}
              </div>

              {/* Upload Button (styled like your settings input) */}
              <div className="flex-1">
                <input
                  ref={fileInputRef}
                  id="profile-pic"
                  type="file"
                  accept="image/*"
                  onChange={handleProfilePicChange}
                  className="sr-only"
                />
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                  <Button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-2xl bg-[#2A81CA] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1569B0]"
                  >
                    Choose File
                  </Button>
                  <span className="text-muted-foreground text-sm">
                    {selectedFileName || "No file chosen"}
                  </span>
                </div>
                <p className="text-muted-foreground mt-1 text-xs">
                  Upload a profile picture
                </p>
              </div>
            </div>
          </div>

          <Button
            className="w-full text-sm sm:text-base"
            onClick={signUp}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Signing you up..." : "Sign Up"}
          </Button>
        </div>

        <p className="text-muted-foreground mt-4 text-center text-xs">
          Already have an account?{" "}
          <Link
            href="/login"
            className="hover:text-foreground underline underline-offset-2"
          >
            Log in here
          </Link>
        </p>
      </div>
    </div>
  );
}
