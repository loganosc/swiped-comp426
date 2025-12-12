/**
 * Buy Meal Swipe Page
 * Shows available meal swipes for sale and allows users to purchase them.
 */

import { useState } from "react";
import type { GetServerSidePropsContext } from "next";
import { useRouter } from "next/router";
import Head from "next/head";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  Table,
  TableHeader,
  TableHead,
  TableRow,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { createSupabaseServerClient } from "@/utils/supabase/clients/server-props";
import { api } from "@/utils/trpc/api";
import { MessageSquare } from "lucide-react";
import { showAlert } from "@/utils/alert";

export default function BuyPage() {
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [negotiatingId, setNegotiatingId] = useState<string | null>(null);
  const apiUtils = api.useUtils();
  const router = useRouter();

  // Fetch available sell listings
  const {
    data: availableSwipes,
    isLoading,
    isError,
  } = api.swipes.listSwipes.useQuery({
    postType: "sell",
    excludeSelf: true,
  });

  // Mutation to create a transaction
  const { mutateAsync: createTransaction } =
    api.transactions.createTransaction.useMutation();

  // Mutation to start or fetch a conversation
  const { mutateAsync: startConversation } =
    api.conversations.startConversation.useMutation();

  const handlePurchase = async (swipeId: string) => {
    setPurchasingId(swipeId);
    try {
      await createTransaction({
        kind: "swipe",
        swipeId,
      });

      // Refresh the lists
      await apiUtils.swipes.invalidate();
      await apiUtils.transactions.invalidate();

      showAlert("Purchase successful! You can view this in your dashboard.");
    } catch (error) {
      console.error(error);
      showAlert(
        "There was an error processing your purchase. Please try again.",
      );
    } finally {
      setPurchasingId(null);
    }
  };

  const handleNegotiate = async (swipeId: string) => {
    if (!swipeId) {
      console.error("handleNegotiate called without swipeId");
      return;
    }

    setNegotiatingId(swipeId);

    try {
      const conversation = await startConversation({ swipeId });
      await createTransaction({
        kind: "conversation",
        conversationId: conversation.id,
        swipeId,
      });
      router.push(`/chat?conversationId=${conversation.id}`);
    } catch (error) {
      console.error("Error in startConversation:", error);
      showAlert(
        "There was an error starting the conversation. Please try again.",
      );
    } finally {
      setNegotiatingId(null);
    }
  };

  const formatPrice = (price: string) => {
    return `$${parseFloat(price).toFixed(2)}`;
  };

  const formatTimeRange = (start: string | Date, end: string | Date) => {
    const startDate = new Date(start);
    const endDate = new Date(end);
    const startStr = startDate.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    const endStr = endDate.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    return `${startStr} - ${endStr}`;
  };

  return (
    <>
      <Head>
        <title>Buy Meal Swipes | Swiped UNC</title>
        <meta
          name="description"
          content="Browse all available meal swipes posted by UNC students. Purchase securely or negotiate prices through Swiped."
        />
      </Head>
      <div className="space-y-4 p-4 sm:space-y-6 sm:p-6">
        {/* Header */}
        <div>
          <h1 className="text-secondary-foreground text-2xl font-bold tracking-tight">
            Buy a Meal Swipe
          </h1>
          <p className="text-secondary text-sm font-semibold">
            Browse available meal swipes from other students and purchase the
            one that fits your needs.
          </p>
        </div>

        {/* Available Swipes List */}
        <Card className="custom-card">
          <CardHeader className="custom-card-header-wrap">
            <CardTitle className="custom-card-title">
              Available Meal Swipes
            </CardTitle>
            <CardDescription className="custom-card-subheader">
              Purchase a meal swipe from another student
            </CardDescription>
          </CardHeader>
          <CardContent className="custom-card-content-wrap">
            {isLoading && (
              <div className="text-accent py-8 text-center font-medium">
                Loading available swipes...
              </div>
            )}

            {isError && (
              <div className="text-destructive py-8 text-center">
                There was an error loading available swipes. Please try again.
              </div>
            )}

            {!isLoading &&
              !isError &&
              (!availableSwipes || availableSwipes.length === 0) && (
                <div className="text-secondary py-8 text-center font-medium">
                  No meal swipes available for purchase at the moment.
                </div>
              )}

            {!isLoading &&
              !isError &&
              availableSwipes &&
              availableSwipes.length > 0 && (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="min-w-[120px]">
                          Dining Hall
                        </TableHead>
                        <TableHead className="min-w-40">
                          Available Time
                        </TableHead>
                        <TableHead className="min-w-20">Price</TableHead>
                        <TableHead className="min-w-[200px] text-right">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {availableSwipes
                        .filter((swipe) => new Date(swipe.endTime) > new Date())
                        .map((swipe) => (
                          <TableRow key={swipe.id}>
                            <TableCell className="font-medium">
                              {swipe.diningHall}
                            </TableCell>
                            <TableCell>
                              {formatTimeRange(swipe.startTime, swipe.endTime)}
                            </TableCell>
                            <TableCell>{formatPrice(swipe.price)}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleNegotiate(swipe.id)}
                                  disabled={negotiatingId === swipe.id}
                                  className="gap-2"
                                >
                                  <MessageSquare className="h-4 w-4" />
                                  {negotiatingId === swipe.id
                                    ? "Starting..."
                                    : "Negotiate"}
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() => handlePurchase(swipe.id)}
                                  disabled={purchasingId === swipe.id}
                                >
                                  {purchasingId === swipe.id
                                    ? "Processing..."
                                    : "Purchase"}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </div>
              )}
          </CardContent>
        </Card>
      </div>
    </>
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
