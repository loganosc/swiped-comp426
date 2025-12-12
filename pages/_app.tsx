/**
 * The _app component is the top-level component wrapping all pages
 * in the application.
 *
 * @author Ajay Gandecha <agandecha@unc.edu>
 * @license MIT
 * @see https://comp426-25f.github.io/
 */

import { ThemeProvider } from "@/components/theme/theme-provider";
import { Layout } from "@/components/layout/layout";
import "@/styles/globals.css";
import type { AppProps } from "next/app";
import { api } from "@/utils/trpc/api";
import { useRouter } from "next/router";
import { Analytics } from "@vercel/analytics/next";
import Head from "next/head";

function App({ Component, pageProps }: AppProps) {
  const router = useRouter();

  // Pages that should NOT have the sidebar layout
  const noLayoutPages = ["/login", "/signup"];
  const showLayout = !noLayoutPages.includes(router.pathname);

  return (
    <>
      <Head>
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1.0, maximum-scale=5.0, user-scalable=yes"
        />
      </Head>
      <ThemeProvider
        attribute="class"
        defaultTheme="auto"
        enableSystem
        disableTransitionOnChange
      >
        {showLayout ? (
          <Layout>
            <Component {...pageProps} />
          </Layout>
        ) : (
          <Component {...pageProps} />
        )}
        <Analytics />
      </ThemeProvider>
    </>
  );
}

export default api.withTRPC(App);
