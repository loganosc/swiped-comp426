/**
 * Sell Meal Swipe Page
 * Enables users with extra meal swipes to list them for sale at a chosen price.
 */

import { useState, FormEvent, useEffect } from "react";
import type { GetServerSidePropsContext } from "next";
import { useRouter } from "next/router";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import Head from "next/head";
import { showAlert } from "@/utils/alert";

import {
  Table,
  TableHeader,
  TableHead,
  TableRow,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { createSupabaseServerClient } from "@/utils/supabase/clients/server-props";
import { api } from "@/utils/trpc/api";
import { Trash2, MessageSquare } from "lucide-react";

export default function SellPage() {
  const apiUtils = api.useUtils();
  const router = useRouter();

  // Form state
  const [diningHall, setDiningHall] = useState("");
  const [price, setPrice] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [minDateTime, setMinDateTime] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [negotiatingId, setNegotiatingId] = useState<string | null>(null);

  // Get current user's listings
  const {
    data: myListings,
    isLoading: listingsLoading,
    isError: listingsError,
  } = api.swipes.getMySwipes.useQuery();

  // Get buy requests from other users
  const {
    data: buyRequests,
    isLoading: buyRequestsLoading,
    isError: buyRequestsError,
  } = api.swipes.listSwipes.useQuery({
    postType: "buy",
    excludeSelf: true,
  });

  // tRPC mutations
  const { mutateAsync: createSwipe } = api.swipes.createSwipe.useMutation();
  const { mutateAsync: updateSwipeStatus } =
    api.swipes.updateSwipeStatus.useMutation();
  const { mutateAsync: startConversation } =
    api.conversations.startConversation.useMutation();

  // Set minimum datetime to current time
  useEffect(() => {
    const now = new Date();
    const formatted = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setMinDateTime(formatted);
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await createSwipe({
        diningHall,
        postType: "sell",
        price,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        notes: notes || undefined,
      });

      setDiningHall("");
      setPrice("");
      setStartTime("");
      setEndTime("");
      setNotes("");
      await apiUtils.swipes.invalidate();
      showAlert("Listing created successfully!");
    } catch (error) {
      console.error(error);
      showAlert("There was an error creating your listing. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveListing = async (swipeId: string) => {
    if (!window.confirm("Are you sure you want to remove this listing?")) {
      return;
    }

    setRemovingId(swipeId);
    try {
      await updateSwipeStatus({
        swipeId,
        status: "cancelled",
      });
      await apiUtils.swipes.invalidate();
      showAlert("Listing removed successfully!");
    } catch (error) {
      console.error(error);
      showAlert("There was an error removing your listing. Please try again.");
    } finally {
      setRemovingId(null);
    }
  };

  const handleNegotiate = async (swipeId: string) => {
    setNegotiatingId(swipeId);
    try {
      const conversation = await startConversation({ swipeId });

      // Navigate to the chat page with the conversation
      router.push(`/chat?conversationId=${conversation.id}`);
    } catch (error) {
      console.error(error);
      showAlert(
        "There was an error starting the conversation. Please try again.",
      );
    } finally {
      setNegotiatingId(null);
    }
  };

  const formatPrice = (price: string) =>
    `$${parseFloat(price).toFixed(2) || "0.00"}`;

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

  // Only show open listings
  // Only show open listings
  const openListings =
    myListings?.filter((swipe) => swipe.status === "open") || [];

  return (
    <>
      <Head>
        <title>Sell Swipes | Swiped UNC</title>
        <meta
          name="description"
          content="Post a meal swipe for sale at a dining hall at UNC"
        />
      </Head>
      <div className="space-y-4 p-4 sm:space-y-6 sm:p-6">
        {/* Header */}
        <div>
          <h1 className="text-secondary-foreground text-2xl font-bold tracking-tight">
            Sell a Meal Swipe
          </h1>
          <p className="text-secondary text-sm font-semibold">
            List your extra meal swipes for sale. Set your price and
            availability, and we&apos;ll connect you with buyers.
          </p>
        </div>

        {/* Create Listing */}
        <Card className="custom-card">
          <CardHeader className="custom-card-header-wrap">
            <CardTitle className="custom-card-title">Create Listing</CardTitle>
            <CardDescription className="custom-card-subheader">
              Fill out the details for the meal swipe you&apos;d like to sell.
            </CardDescription>
          </CardHeader>

          <CardContent className="custom-card-content-wrap">
            <form className="space-y-6 text-sm" onSubmit={handleSubmit}>
              {/* Row 1: dining hall + price */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label
                    htmlFor="diningHall"
                    className="text-secondary text-sm font-semibold"
                  >
                    Dining Hall
                  </Label>
                  <Select value={diningHall} onValueChange={setDiningHall}>
                    <SelectTrigger
                      id="diningHall"
                      className="flex h-11 w-full items-center justify-between rounded-full border-2 px-4 text-sm font-medium"
                    >
                      <SelectValue placeholder="Select a dining hall" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Lenoir">Lenoir</SelectItem>
                      <SelectItem value="Chase">Chase</SelectItem>
                      <SelectItem value="Either">Either</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-2">
                  <Label
                    htmlFor="price"
                    className="text-secondary text-sm font-semibold"
                  >
                    Your Asking Price ($)
                  </Label>
                  <Input
                    id="price"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="5.00"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    required
                    className="text(var--muted-foreground) h-11 w-full rounded-full border-2 px-4 text-sm font-medium"
                  />
                </div>
              </div>

              {/* Row 2: start / end time */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label
                    htmlFor="startTime"
                    className="text-secondary text-sm font-semibold"
                  >
                    Available From
                  </Label>
                  <Input
                    id="startTime"
                    type="datetime-local"
                    value={startTime}
                    min={minDateTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                    className="text(var--muted-foreground) h-11 rounded-full border-2 px-4 text-sm font-medium"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label
                    htmlFor="endTime"
                    className="text-secondary text-sm font-semibold"
                  >
                    Available Until
                  </Label>
                  <Input
                    id="endTime"
                    type="datetime-local"
                    value={endTime}
                    min={startTime || minDateTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    required
                    className="text(var--muted-foreground) h-11 rounded-full border-2 px-4 text-sm font-medium"
                  />
                </div>
              </div>

              {/* Row 3: notes */}
              <div className="flex flex-col gap-2">
                <Label
                  htmlFor="notes"
                  className="text-secondary text-sm font-semibold"
                >
                  Additional Notes (Optional)
                </Label>
                <Textarea
                  id="notes"
                  placeholder="Any special requirements or meeting preferences..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  className="text(var--muted-foreground) font-regular rounded-2xl border-2 px-4 py-3 text-sm"
                />
              </div>

              {/* Row 4: button */}
              <div className="flex justify-end">
                <Button
                  type="submit"
                  className="rounded-full px-10 py-3 text-sm font-bold"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Creating Listing..." : "Create Listing"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Active Listings */}
        <Card className="custom-card">
          <CardHeader className="custom-card-header-wrap">
            <CardTitle className="custom-card-title">
              Your Active Listings
            </CardTitle>
            <CardDescription className="custom-card-subheader">
              Manage your current meal swipe listings.
            </CardDescription>
          </CardHeader>
          <CardContent className="custom-card-content-wrap">
            {listingsLoading && (
              <div className="text-accent py-8 text-center font-medium">
                Loading your listings...
              </div>
            )}

            {listingsError && (
              <div className="text-accent py-8 text-center font-medium">
                There was an error loading your listings. Please try again.
              </div>
            )}

            {!listingsLoading &&
              !listingsError &&
              openListings.length === 0 && (
                <div className="text-accent py-8 text-center font-medium">
                  You don&apos;t have any active listings yet. Create one above
                  to get started!
                </div>
              )}

            {!listingsLoading && !listingsError && openListings.length > 0 && (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[120px]">
                        Dining Hall
                      </TableHead>
                      <TableHead className="min-w-40">Available Time</TableHead>
                      <TableHead className="min-w-20">Price</TableHead>
                      <TableHead className="min-w-[120px] text-right">
                        Action
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {openListings.map((swipe) => (
                      <TableRow key={swipe.id}>
                        <TableCell className="font-medium">
                          {swipe.diningHall}
                        </TableCell>
                        <TableCell>
                          {formatTimeRange(swipe.startTime, swipe.endTime)}
                        </TableCell>
                        <TableCell>{formatPrice(swipe.price)}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => handleRemoveListing(swipe.id)}
                            disabled={removingId === swipe.id}
                            className="gap-2"
                          >
                            <Trash2 className="h-4 w-4" />
                            {removingId === swipe.id ? "Removing..." : "Remove"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Buy Requests from Others */}
        <Card className="custom-card">
          <CardHeader className="custom-card-header-wrap">
            <CardTitle className="custom-card-title">Buy Requests</CardTitle>
            <CardDescription className="custom-card-subheader">
              Students looking to buy meal swipes - negotiate and make a deal!
            </CardDescription>
          </CardHeader>
          <CardContent className="custom-card-content-wrap">
            {buyRequestsLoading && (
              <div className="text-accent py-8 text-center font-medium">
                Loading buy requests...
              </div>
            )}

            {buyRequestsError && (
              <div className="text-accent py-8 text-center font-medium">
                There was an error loading buy requests. Please try again.
              </div>
            )}

            {!buyRequestsLoading &&
              !buyRequestsError &&
              (!buyRequests || buyRequests.length === 0) && (
                <div className="text-muted-foreground py-8 text-center">
                  No buy requests available at the moment.
                </div>
              )}

            {!buyRequestsLoading &&
              !buyRequestsError &&
              buyRequests &&
              buyRequests.length > 0 && (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="min-w-[120px]">
                          Dining Hall
                        </TableHead>
                        <TableHead className="min-w-40">
                          Requested Time
                        </TableHead>
                        <TableHead className="min-w-20">
                          Offered Price
                        </TableHead>
                        <TableHead className="min-w-[120px] text-right">
                          Action
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {buyRequests.map((swipe) => (
                        <TableRow key={swipe.id}>
                          <TableCell className="font-medium">
                            {swipe.diningHall}
                          </TableCell>
                          <TableCell>
                            {formatTimeRange(swipe.startTime, swipe.endTime)}
                          </TableCell>
                          <TableCell>{formatPrice(swipe.price)}</TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="default"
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
