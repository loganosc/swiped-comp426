/**
 * Dashboard Home Page
 */

import { createSupabaseServerClient } from "@/utils/supabase/clients/server-props";
import { api } from "@/utils/trpc/api";
import type { GetServerSidePropsContext } from "next";
import Head from "next/head";

import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table,
  TableHeader,
  TableHead,
  TableRow,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

// Shape of what getMyTransactions returns
type TransactionWithSwipe = {
  transaction: {
    id: string;
    amount: string | number;
    createdAt: string | Date;
    buyerId: string;
    sellerId: string;
    swipeId: string;
  };
  swipe?: {
    id: string;
    diningHall: string;
    startTime: string | Date;
    endTime: string | Date;
    postType: "buy" | "sell";
    price: string;
    status: string;
  };
};

type WeeklyChartRow = {
  week: string;
  weekStart: number;
  purchases: number;
  sales: number;
};

export default function Home() {
  // Get current user profile to determine user ID
  const { data: profile } = api.profiles.getMyProfile.useQuery();

  const {
    data: swipes,
    //  isLoading: swipesLoading,
    //  isError: swipesError,
  } = api.swipes.getMySwipes.useQuery();

  const {
    data: transactions,
    // isLoading: transactionsLoading,
    // isError: transactionsError,
  } = api.transactions.getMyTransactions.useQuery();

  //  const isLoading = swipesLoading || transactionsLoading;

  /*
    if (isLoading) {
      return (
        <div className="p-6">
          <p className="text-lg font-semibold">Loading your dashboard...</p>
        </div>
      );
    }
    */
  /*
    if (swipesError || transactionsError) {
      return (
        <div className="p-6">
          <p className="text-lg font-semibold">
            There was an error loading your data. Please try refreshing the page.
          </p>
        </div>
      );
    }
    */

  // Fallbacks so TS doesn't yell
  const safeSwipes = swipes ?? [];
  const safeTransactions: TransactionWithSwipe[] = (transactions ??
    []) as TransactionWithSwipe[];
  const userId = profile?.id;

  // Separate purchases (where I'm the buyer) from sales (where I'm the seller)
  const purchases = safeTransactions.filter(
    (tx) => userId && tx.transaction.buyerId === userId,
  );

  const sales = safeTransactions.filter(
    (tx) => userId && tx.transaction.sellerId === userId,
  );

  // Prepare chart data - group transactions by week
  const getWeekStart = (date: Date) => {
    const startOfWeek = new Date(date);
    const dayIndex = startOfWeek.getDay();
    startOfWeek.setDate(startOfWeek.getDate() - dayIndex);
    startOfWeek.setHours(0, 0, 0, 0);
    return startOfWeek;
  };

  const formatWeekLabel = (date: Date) =>
    date.toLocaleDateString("en-US", { month: "short", day: "numeric" });

  const weeklyData: Record<string, WeeklyChartRow> = {};

  safeTransactions.forEach((tx) => {
    const date = new Date(tx.transaction.createdAt);
    const weekStart = getWeekStart(date);
    const weekKey = weekStart.toISOString();

    if (!weeklyData[weekKey]) {
      weeklyData[weekKey] = {
        week: formatWeekLabel(weekStart),
        weekStart: weekStart.getTime(),
        purchases: 0,
        sales: 0,
      };
    }

    if (userId && tx.transaction.buyerId === userId) {
      weeklyData[weekKey].purchases += 1;
    } else if (userId && tx.transaction.sellerId === userId) {
      weeklyData[weekKey].sales += 1;
    }
  });

  const chartData = Object.values(weeklyData)
    .sort((a, b) => a.weekStart - b.weekStart)
    .slice(-8);

  const chartConfig = {
    purchases: {
      label: "Purchases",
      color: "var(--chart-1)",
    },
    sales: {
      label: "Sales",
      color: "var(--chart-2)",
    },
  };

  // Total dollar amount from transactions
  const totalBalance = safeTransactions.reduce<number>((sum, tx) => {
    if (!userId) return sum;
    const amount = Number(tx.transaction.amount ?? 0);
    // If I'm the seller, I earned money (+), if buyer, I spent money (-)
    return sum + (tx.transaction.sellerId === userId ? amount : -amount);
  }, 0);

  const currency = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <>
      {/* SEO for dashboard page */}
      <Head>
        <title>Dashboard | Swiped UNC</title>
        <meta
          name="description"
          content="See your meal swipe balance, track purchases and sales, and review recent transactions in your Swiped dashboard."
        />
      </Head>
      <div className="space-y-4 p-4 sm:space-y-6 sm:p-6">
        {/* Top header */}
        <header className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="main-title">Dashboard</h1>
            <p className="subheader">
              Track your meal swipes, purchases, and listings all in one place.
            </p>
          </div>
        </header>

        {/* Top row: card + chart placeholder */}
        <div className="grid gap-4 sm:gap-6 md:grid-cols-2">
          {/* My Swipes card */}
          <Card className="bg-gradient-to-b from-[#1569b0] via-[#2A81CA] to-[#74A4D0] text-white shadow-lg">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs tracking-wide text-blue-100 uppercase">
                My Swipes
              </CardDescription>
              <CardTitle className="text-2xl font-semibold sm:text-3xl">
                {currency.format(totalBalance)}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex justify-between">
                <div>
                  <p className="text-xs text-blue-100/80">Card Holder</p>
                  <p className="font-medium">
                    {" "}
                    {profile?.displayName || "Loading..."}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-blue-100/80">Swipes</p>
                  <p className="text-right font-medium">
                    {safeSwipes.length} active
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <div>
                  <p className="text-blue-100/80">Plan</p>
                  <p className="font-medium">Carolina Meal Plan</p>
                </div>
                <div className="inline-flex items-center gap-1 rounded-2xl bg-blue-800/60 px-3 py-1 text-xs">
                  <span className="h-2 w-2 rounded-2xl bg-emerald-300" />
                  Active
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Swipe Activity Chart */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="custom-card-title">
                Swipe Activity
              </CardTitle>
              <CardDescription className="custom-card-subheader">
                Your purchases and sales over time
              </CardDescription>
            </CardHeader>
            <CardContent>
              {chartData.length > 0 ? (
                <ChartContainer
                  config={chartConfig}
                  className="h-[200px] w-full"
                >
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="week"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      allowDecimals={false}
                    />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar
                      dataKey="purchases"
                      fill="var(--color-purchases)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="sales"
                      fill="var(--color-sales)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ChartContainer>
              ) : (
                <div className="bg-muted/40 text-muted-foreground mt-2 flex h-[200px] items-center justify-center rounded-2xl border-2 p-6 text-sm">
                  <p>No transaction data yet</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Recent Transactions section */}
        <section className="space-y-3">
          <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="custom-card-title">Recent Transactions</h2>
              <p className="custom-card-subheader">
                View all of your swipe purchases and listings.
              </p>
            </div>
          </div>

          <Tabs defaultValue="all" className="w-full">
            <TabsList className="flex w-full flex-row flex-nowrap justify-start gap-2 overflow-x-auto whitespace-nowrap rounded-2xl sm:gap-3">
              <TabsTrigger
                value="all"
                className="flex-1 shrink-0 rounded-2xl sm:flex-none"
              >
                All Transactions
              </TabsTrigger>
              <TabsTrigger
                value="purchases"
                className="flex-1 shrink-0 rounded-2xl sm:flex-none"
              >
                Purchases
              </TabsTrigger>
              <TabsTrigger
                value="sales"
                className="flex-1 shrink-0 rounded-2xl sm:flex-none"
              >
                Sales
              </TabsTrigger>
            </TabsList>

            {/* All */}
            <TabsContent value="all">
              <TransactionsTable
                transactions={safeTransactions}
                userId={userId}
              />
            </TabsContent>

            {/* Purchases */}
            <TabsContent value="purchases">
              <PurchasesTable transactions={purchases} />
            </TabsContent>

            {/* Sales/Listings */}
            <TabsContent value="sales">
              <SalesTable transactions={sales} />
            </TabsContent>
          </Tabs>
        </section>
      </div>
    </>
  );
}

function TransactionsTable({
  transactions,
  userId,
}: {
  transactions: TransactionWithSwipe[];
  userId: string | null | undefined;
}) {
  if (!transactions.length) {
    return (
      <div className="bg-muted/40 text(var--muted-foreground) font-regular mt-4 rounded-2xl border-2 p-6 text-sm">
        No transactions to display yet.
      </div>
    );
  }

  const formatAmount = (amount: number, isSeller: boolean) => {
    const value = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(Math.abs(amount));
    return isSeller ? `+${value}` : `-${value}`;
  };

  return (
    <Card className="mt-4">
      <CardContent className="p-0">
        <div className="overflow-x-auto p-3 sm:p-0">
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[120px] whitespace-nowrap">
                  Dining Hall
                </TableHead>
                <TableHead className="min-w-[140px] whitespace-nowrap">
                  Time
                </TableHead>
                <TableHead className="min-w-20 whitespace-nowrap">
                  Type
                </TableHead>
                <TableHead className="min-w-[100px] whitespace-nowrap">
                  Date
                </TableHead>
                <TableHead className="min-w-[100px] text-right whitespace-nowrap">
                  Amount
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.map((tx) => {
                const isSeller = userId === tx.transaction.sellerId;
                const amount = Number(tx.transaction.amount ?? 0);
                return (
                  <TableRow key={tx.transaction.id}>
                    <TableCell className="font-medium">
                      {tx.swipe?.diningHall ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm">
                      {tx.swipe?.startTime
                        ? new Date(tx.swipe.startTime).toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-2xl px-2 py-1 text-xs font-medium ${
                          isSeller
                            ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                            : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                        }`}
                      >
                        {isSeller ? "Sale" : "Purchase"}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm">
                      {tx.transaction.createdAt
                        ? new Date(
                            tx.transaction.createdAt,
                          ).toLocaleDateString()
                        : "—"}
                    </TableCell>
                    <TableCell
                      className={`text-right text-sm font-medium ${
                        isSeller
                          ? "text-green-600 dark:text-green-400"
                          : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {formatAmount(amount, isSeller)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function PurchasesTable({
  transactions,
}: {
  transactions: TransactionWithSwipe[];
}) {
  if (!transactions.length) {
    return (
      <div className="bg-muted/40 text-muted-foreground mt-4 rounded-md border p-6 text-sm">
        You haven&apos;t purchased any meal swipes yet.
      </div>
    );
  }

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
    const endStr = endDate.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
    return `${startStr} - ${endStr}`;
  };

  return (
    <Card className="mt-4">
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[120px]">Dining Hall</TableHead>
                <TableHead className="min-w-40">Available Time</TableHead>
                <TableHead className="min-w-[120px]">Purchase Date</TableHead>
                <TableHead className="min-w-[100px] text-right">
                  Amount Paid
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.map((tx) => (
                <TableRow key={tx.transaction.id}>
                  <TableCell className="font-medium">
                    {tx.swipe?.diningHall ?? "—"}
                  </TableCell>
                  <TableCell>
                    {tx.swipe?.startTime && tx.swipe?.endTime
                      ? formatTimeRange(tx.swipe.startTime, tx.swipe.endTime)
                      : "—"}
                  </TableCell>
                  <TableCell className="text-sm">
                    {tx.transaction.createdAt
                      ? new Date(tx.transaction.createdAt).toLocaleDateString()
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right text-sm font-medium text-red-600 dark:text-red-400">
                    {tx.swipe?.price ? formatPrice(tx.swipe.price) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function SalesTable({
  transactions,
}: {
  transactions: TransactionWithSwipe[];
}) {
  if (!transactions.length) {
    return (
      <div className="bg-muted/40 text-muted-foreground mt-4 rounded-md border p-6 text-sm">
        You haven&apos;t sold any meal swipes yet.
      </div>
    );
  }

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
    const endStr = endDate.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
    return `${startStr} - ${endStr}`;
  };

  return (
    <Card className="mt-4">
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[120px]">Dining Hall</TableHead>
                <TableHead className="min-w-40">Available Time</TableHead>
                <TableHead className="min-w-[120px]">Sale Date</TableHead>
                <TableHead className="min-w-[100px] text-right">
                  Amount Earned
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.map((tx) => (
                <TableRow key={tx.transaction.id}>
                  <TableCell className="font-medium">
                    {tx.swipe?.diningHall ?? "—"}
                  </TableCell>
                  <TableCell>
                    {tx.swipe?.startTime && tx.swipe?.endTime
                      ? formatTimeRange(tx.swipe.startTime, tx.swipe.endTime)
                      : "—"}
                  </TableCell>
                  <TableCell className="text-sm">
                    {tx.transaction.createdAt
                      ? new Date(tx.transaction.createdAt).toLocaleDateString()
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right text-sm font-medium text-green-600 dark:text-green-400">
                    +{tx.swipe?.price ? formatPrice(tx.swipe.price) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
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
