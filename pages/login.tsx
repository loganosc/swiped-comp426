/**
 * Home / Login page:
 * - Shows Swiped logo + short description
 * - Has a real login form wired to Supabase
 * - Includes "Sign up" link at the bottom
 */

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/router";
import { useState, FormEvent } from "react";
import Head from "next/head";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSupabaseComponentClient } from "@/utils/supabase/clients/component";
import { showAlert } from "@/utils/alert";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createSupabaseComponentClient();

  // Form state (from LoginPage)
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  // Supabase login logic (from LoginPage)
  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    if (error) {
      // you can style this later with a toast instead of alert
      showAlert(error.message ?? "Unable to log in.");
    } else {
      // go to main app after login
      router.push("/");
    }
  };

  return (
    <>
      <Head>
        <title>Login | Swiped UNC</title>
        <meta
          name="description"
          content="Log in to Swiped to buy and sell UNC dining swipes instantly. Access your dashboard, listings, transactions, and messages."
        />
      </Head>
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
            Buy and sell UNC dining swipes instantly. Log in to access your
            dashboard and start posting, buying, and selling swipes with other
            students.
          </p>
        </div>

        {/* Login card */}
        <div className="bg-card w-full max-w-sm rounded-xl border p-4 shadow-sm sm:max-w-md sm:p-5 md:p-6">
          <h2 className="mb-1 text-base font-semibold sm:text-lg md:text-xl">
            Log in to continue
          </h2>
          <p className="text-muted-foreground mb-3 text-xs sm:mb-4 sm:text-sm">
            Use your UNC email to sign in and access your Swiped dashboard.
          </p>

          <form className="flex flex-col gap-3 sm:gap-4" onSubmit={handleLogin}>
            <div className="flex flex-col gap-2">
              <Label htmlFor="email" className="text-sm">
                Email
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="onyen@unc.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="password" className="text-sm">
                Password
              </Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button
              type="submit"
              className="w-full text-sm sm:text-base"
              disabled={loading}
            >
              {loading ? "Logging in..." : "Log In"}
            </Button>
          </form>

          <p className="text-muted-foreground mt-4 text-center text-xs">
            Don&apos;t have an account?{" "}
            <Link
              href="/signup"
              className="hover:text-foreground underline underline-offset-2"
            >
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}
