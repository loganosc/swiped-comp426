/**
 * Chat Page
 * Displays all conversations for the current user and allows them to select and view individual chats.
 */

import { useState, useEffect, useRef } from "react";
import type { GetServerSidePropsContext } from "next";
import { useRouter } from "next/router";
import Image from "next/image";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { createSupabaseServerClient } from "@/utils/supabase/clients/server-props";
import { createSupabaseComponentClient } from "@/utils/supabase/clients/component";
import {
  broadcastMessageChange,
  broadcastTransactionChange,
} from "@/utils/supabase/realtime";
import { api } from "@/utils/trpc/api";
import { showAlert } from "@/utils/alert";
import { Send, ArrowLeft, User } from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type {
  RichConversation,
  ConversationTransaction,
} from "@/server/models/responses";

export default function ChatPage() {
  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(null);

  const [messageContent, setMessageContent] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    messageId: string;
    x: number;
    y: number;
  } | null>(null);
  const [proposalInputs, setProposalInputs] = useState<Record<string, string>>(
    {},
  );
  const supabase = createSupabaseComponentClient();
  const router = useRouter();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const utils = api.useUtils();

  // Get all conversations
  const { data: conversations, isLoading: conversationsLoading } =
    api.conversations.getMyConversations.useQuery();

  const selectedConversation =
    selectedConversationId && conversations
      ? (conversations.find((conv) => conv.id === selectedConversationId) ??
        null)
      : null;

  useEffect(() => {
    console.dir(selectedConversation);
  }, [selectedConversation]);

  // Get unread counts
  const { data: unreadCounts } = api.conversations.getUnreadCounts.useQuery(
    undefined,
    { refetchInterval: 15000 }, // Poll every 15 seconds for realtime updates
  );

  // Mutation to mark conversation as read
  const { mutateAsync: markAsRead } =
    api.conversations.markConversationAsRead.useMutation({
      onSuccess: () => {
        utils.conversations.getUnreadCounts.invalidate();
      },
    });

  // Helper to get unread count for a conversation
  const getUnreadCount = (conversationId: string) => {
    return (
      unreadCounts?.find((c) => c.conversationId === conversationId)
        ?.unreadCount || 0
    );
  };

  // Update the transaction and swipe in-place instead of triggering a complete refresh
  // I know this is cursed but it's the 11th hour and I'd really rather stick w/ nested relations
  // Rather than load everything in separate queries
  // const { mutate: completeNegotiation } =
  //   api.transactions.completeNegotiation.useMutation({
  //     onSuccess: (_, tsxId) => {
  //       utils.conversations.getMyConversations.setData(
  //         undefined,
  //         (conversations) =>
  //           conversations?.map((conversation) => {
  //             conversation.transactions = conversation.transactions.map(
  //               (tsx) => {
  //                 if (tsx.id == tsxId) {
  //                   tsx.status = "completed";
  //                   tsx.amount = tsx.swipe.price;
  //                   tsx.swipe.status = "completed";
  //                 }
  //                 return tsx;
  //               },
  //             );
  //             return conversation;
  //           }),
  //       );
  //       const updatedSelected = conversations?.find(
  //         (conv) => conv.id === selectedConversationId,
  //       );
  //       setSelectedConversationId(updatedSelected?.id ?? null);
  //     },
  //   });

  const processedConversationIdRef = useRef<string | null>(null);

  // Handle direct navigation to a specific conversation
  useEffect(() => {
    if (!router.isReady || !conversations) return;

    const conversationParam = router.query.conversationId;
    if (typeof conversationParam !== "string") {
      processedConversationIdRef.current = null;
      return;
    }

    if (processedConversationIdRef.current === conversationParam) {
      return;
    }

    const conv = conversations.find((c) => c.id === conversationParam);
    if (!conv) return;

    processedConversationIdRef.current = conversationParam;
    setSelectedConversationId(conv.id);
    markAsRead({ conversationId: conv.id });
  }, [router.isReady, router.query.conversationId, conversations, markAsRead]);

  useEffect(() => {
    if (selectedConversationId && conversations && !selectedConversation) {
      setSelectedConversationId(null);
    }
  }, [selectedConversationId, conversations, selectedConversation]);

  // Get messages for selected conversation
  const {
    data: messages,
    isLoading: messagesLoading,
    refetch: refetchMessages,
  } = api.messages.getConversationMessages.useQuery(
    { conversationId: selectedConversationId || "" },
    { enabled: !!selectedConversationId },
  );

  // Mark conversation as read when messages are loaded/changed
  useEffect(() => {
    if (selectedConversation && messages && messages.length > 0) {
      markAsRead({ conversationId: selectedConversation.id });
    }
  }, [messages, selectedConversation, markAsRead]);

  // Get current user
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useEffect(() => {
    const fetchUser = async () => {
      const { data } = await supabase.auth.getUser();
      if (data?.user) {
        setCurrentUserId(data.user.id);
      }
    };
    fetchUser();
  }, [supabase]);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Real-time subscription for messages
  useEffect(() => {
    if (!selectedConversationId) return;

    let channel: RealtimeChannel;

    const setupRealtimeSubscription = async () => {
      channel = supabase
        .channel(`conversation:${selectedConversationId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "messages",
            filter: `conversation_id=eq.${selectedConversationId}`,
          },
          async () => {
            await refetchMessages();
            // Refetch unread counts to update the sidebar and conversation list
            utils.conversations.getUnreadCounts.invalidate();
          },
        )
        .on("broadcast", { event: "messageChange" }, async () => {
          await refetchMessages();
        })
        .on("broadcast", { event: "transactionChange" }, async () => {
          await utils.conversations.getMyConversations.invalidate();
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            console.log(
              "Real-time subscription active for conversation:",
              selectedConversationId,
            );
          }
        });
    };

    setupRealtimeSubscription();

    return () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [
    selectedConversationId,
    supabase,
    refetchMessages,
    utils.conversations.getUnreadCounts,
    utils.conversations.getMyConversations,
  ]);

  // Global realtime subscription for all messages (to update unread counts)
  useEffect(() => {
    if (!currentUserId) return;

    const channel = supabase
      .channel("all-messages")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        async () => {
          // Refetch unread counts when any new message is inserted
          utils.conversations.getUnreadCounts.invalidate();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, supabase, utils.conversations.getUnreadCounts]);

  // Global realtime subscription for all transaction updates
  useEffect(() => {
    if (!currentUserId) return;

    const channel = supabase
      .channel("all-transactions")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "transactions",
        },
        (payload) => {
          console.log("Global transaction update:", payload);
          const row = payload.new as Record<string, unknown>;

          // Update the conversations data
          utils.conversations.getMyConversations.setData(
            undefined,
            (conversations) => {
              if (!conversations) return conversations;
              return conversations.map((convo) => ({
                ...convo,
                transactions: convo.transactions.map((trx) => {
                  if (trx.id === row.id) {
                    return {
                      ...trx,
                      status: row.status as typeof trx.status,
                      amount: row.amount as string,
                      proposedPrice: (row.proposed_price as string) ?? null,
                    };
                  }
                  return trx;
                }),
              }));
            },
          );
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, supabase, utils.conversations.getMyConversations]);

  // Send/delete message mutations
  const { mutateAsync: sendMessage } = api.messages.sendMessage.useMutation();
  const { mutateAsync: deleteMessage } =
    api.messages.deleteMessage.useMutation();

  // Price negotiation mutations
  const { mutateAsync: proposePrice, isPending: isProposing } =
    api.transactions.proposePrice.useMutation({
      onSuccess: async () => {
        await utils.conversations.getMyConversations.invalidate();
        await refetchMessages();
        if (selectedConversationId) {
          broadcastTransactionChange(supabase, selectedConversationId);
        }
      },
    });

  const { mutateAsync: acceptProposal, isPending: isAccepting } =
    api.transactions.acceptProposal.useMutation({
      onSuccess: async () => {
        await utils.conversations.getMyConversations.invalidate();
        await refetchMessages();
        if (selectedConversationId) {
          broadcastTransactionChange(supabase, selectedConversationId);
        }
      },
    });

  const { mutateAsync: rejectProposal, isPending: isRejecting } =
    api.transactions.rejectProposal.useMutation({
      onSuccess: async () => {
        await utils.conversations.getMyConversations.invalidate();
        await refetchMessages();
        if (selectedConversationId) {
          broadcastTransactionChange(supabase, selectedConversationId);
        }
      },
    });

  // Close context menu on click outside
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  const handleDeleteMessage = async (messageId: string) => {
    try {
      await deleteMessage({ messageId });
      setContextMenu(null);

      if (selectedConversation) {
        broadcastMessageChange(supabase, selectedConversation.id);
      }
      await refetchMessages();
    } catch (error) {
      console.error("Error deleting message:", error);
      showAlert("Failed to delete message. Please try again.");
    }
  };

  const handleMessageContextMenu = (
    e: React.MouseEvent,
    messageId: string,
    isOwnMessage: boolean,
  ) => {
    if (!isOwnMessage) return;
    e.preventDefault();
    setContextMenu({ messageId, x: e.clientX, y: e.clientY });
  };

  const handleSendMessage = async () => {
    if (!messageContent.trim() || !selectedConversation) return;

    setIsSending(true);
    try {
      await sendMessage({
        conversationId: selectedConversation.id,
        content: messageContent,
      });
      setMessageContent("");

      broadcastMessageChange(supabase, selectedConversation.id);
      await refetchMessages();
    } catch (error) {
      console.error("Error sending message:", error);
      showAlert("Failed to send message. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const formatTimestamp = (
    timestamp: string | Date | undefined | null,
  ): string => {
    if (!timestamp) return "";

    const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
    if (isNaN(date.getTime())) return "";

    return date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const getOtherParticipant = (conv: RichConversation) => {
    if (!currentUserId) return null;

    if (conv.buyerId === currentUserId) {
      return conv.seller;
    }
    if (conv.sellerId === currentUserId) {
      return conv.buyer;
    }
    return null;
  };

  // Conversation list view
  if (!selectedConversation) {
    return (
      <div className="space-y-4 p-4 sm:space-y-6 sm:p-6">
        {/* Header */}
        <div>
          <h1 className="main-title">Messages</h1>
          <p className="subheader">View and manage your conversations</p>
        </div>

        {/* Conversations List */}
        <Card className="custom-card">
          <CardHeader className="custom-card-header-wrap">
            <CardTitle className="custom-card-title">
              Your Conversations
            </CardTitle>
            <CardDescription className="custom-card-subheader">
              Click on a conversation to view messages
            </CardDescription>
          </CardHeader>
          <CardContent className="custom-card-content-wrap">
            {conversationsLoading && (
              <div className="text-accent py-8 text-center font-medium">
                Loading conversations...
              </div>
            )}

            {!conversationsLoading &&
              (!conversations || conversations.length === 0) && (
                <div className="text-accent py-8 text-center font-medium">
                  No conversations yet. Start one by purchasing a meal swipe or
                  negotiating with a seller.
                </div>
              )}

            {!conversationsLoading &&
              conversations &&
              conversations.length > 0 && (
                <div className="space-y-2">
                  {conversations.map((conv) => {
                    const otherParticipant = getOtherParticipant(conv);
                    const avatarUrl = otherParticipant?.avatarUrl ?? null;
                    const unreadCount = getUnreadCount(conv.id);
                    const hasUnread = unreadCount > 0;

                    return (
                      <button
                        key={conv.id}
                        onClick={() => {
                          setSelectedConversationId(conv.id);
                          markAsRead({ conversationId: conv.id });
                        }}
                        className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition-colors ${
                          hasUnread
                            ? "bg-primary/10 dark:bg-primary/20 border-primary/50 dark:border-primary/40 font-semibold"
                            : "bg-card/80 border-border/70 dark:border-input/60 dark:bg-slate-900/40"
                        } hover:bg-primary/5 dark:hover:bg-primary/10 hover:border-primary/50 dark:hover:border-primary/60`}
                      >
                        {/* Avatar on the left */}
                        <div className="relative flex h-10 w-10 items-center justify-center">
                          <div className="bg-primary flex h-full w-full items-center justify-center overflow-hidden rounded-2xl">
                            {avatarUrl ? (
                              <Image
                                src={avatarUrl}
                                alt={
                                  otherParticipant?.displayName || "User avatar"
                                }
                                width={40}
                                height={40}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <User className="text-primary-foreground h-5 w-5" />
                            )}
                          </div>
                          {hasUnread && (
                            <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-2xl bg-red-500 text-xs font-bold text-white dark:bg-red-400">
                              {unreadCount > 9 ? "9+" : unreadCount}
                            </span>
                          )}
                        </div>

                        {/* Name + timestamp */}
                        <div className="flex-1">
                          <div
                            className={
                              hasUnread
                                ? "text-foreground font-bold"
                                : "text-foreground font-medium"
                            }
                          >
                            {otherParticipant?.displayName || "Unknown User"}
                            <span className="text-muted-foreground ml-2 text-sm font-normal">
                              @{otherParticipant?.username || "unknown"}
                            </span>
                          </div>
                          <div className="text-muted-foreground text-sm">
                            {formatTimestamp(conv.createdAt)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Individual chat view
  const otherParticipant = getOtherParticipant(selectedConversation);

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col gap-1 p-4 pb-8 sm:p-6 sm:pb-10">
      {/* Header */}
      <div className="mb-4 flex items-center gap-4">
        <Button
          variant="default"
          size="sm"
          onClick={() => setSelectedConversationId(null)}
          className="gap-2 bg-[#2A81CA] text-white hover:bg-[#1569B0]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <div>
          <h1 className="custom-card-title flex items-center gap-2 text-lg sm:text-xl">
            <span>{otherParticipant?.displayName || "Conversation"}</span>
            <span className="text-muted-foreground text-sm font-normal">
              @{otherParticipant?.username || ""}
            </span>
          </h1>
          <p className="text-muted-foreground text-sm">
            {formatTimestamp(selectedConversation?.createdAt)}
          </p>
        </div>
      </div>

      {/* Transaction Management */}
      <Card className="border-none bg-transparent shadow-none">
        <CardContent className="space-y-4 overflow-y-auto p-0">
          {selectedConversation.transactions.length > 0 && (
            <div className="flex flex-row flex-wrap justify-start gap-3">
              {selectedConversation.transactions
                .sort(
                  (t1, t2) =>
                    new Date(t1.swipe.startTime).getTime() -
                    new Date(t2.swipe.startTime).getTime(),
                )
                .map((txn: ConversationTransaction) => {
                  const isBuyer = txn.buyerId === currentUserId;
                  const isSeller = txn.sellerId === currentUserId;
                  const isNegotiating = txn.status === "initiated";
                  const hasProposal = txn.proposedPrice !== null;
                  const proposalValue = proposalInputs[txn.id] || "";

                  return (
                    <div
                      key={txn.id}
                      className="bg-card flex min-w-[280px] flex-col justify-between gap-2 rounded-2xl border p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                    >
                      {/* Top: dining hall */}
                      <span className="text-foreground text-sm font-semibold">
                        {txn.swipe.diningHall}
                      </span>

                      {/* Middle: time range */}
                      <span className="text-muted-foreground text-xs">
                        {fmtD1(new Date(txn.swipe.startTime))} –{" "}
                        {fmtD2(new Date(txn.swipe.endTime))}
                      </span>

                      {/* Original price */}
                      <div className="text-muted-foreground text-xs">
                        Listed: ${parseFloat(txn.swipe.price).toFixed(2)}
                      </div>

                      {/* Proposed price (if exists) */}
                      {hasProposal && (
                        <div className="bg-primary/10 rounded-2xl p-2">
                          <div className="text-primary text-xs font-semibold">
                            Proposed Price: $
                            {parseFloat(txn.proposedPrice!).toFixed(2)}
                          </div>
                        </div>
                      )}

                      {/* Bottom: status + actions */}
                      <div className="mt-1 flex flex-col gap-2">
                        <span
                          className={`inline-flex items-center justify-center rounded-2xl px-3 py-1 text-xs font-semibold ${readableConvStatusStyle(
                            txn,
                          )}`}
                        >
                          {readableConvStatus(txn)}
                        </span>

                        {/* Buyer: propose price */}
                        {isNegotiating && isBuyer && !hasProposal && (
                          <div className="flex flex-col gap-1">
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="Enter price"
                              value={proposalValue}
                              onChange={(e) =>
                                setProposalInputs({
                                  ...proposalInputs,
                                  [txn.id]: e.target.value,
                                })
                              }
                              className="h-8 text-xs"
                            />
                            <Button
                              onClick={async () => {
                                if (
                                  !proposalValue ||
                                  parseFloat(proposalValue) <= 0
                                ) {
                                  showAlert("Please enter a valid price");
                                  return;
                                }
                                try {
                                  await proposePrice({
                                    transactionId: txn.id,
                                    proposedPrice:
                                      parseFloat(proposalValue).toFixed(2),
                                  });
                                  setProposalInputs({
                                    ...proposalInputs,
                                    [txn.id]: "",
                                  });
                                  showAlert("Price proposal sent!");
                                } catch (error) {
                                  console.error(
                                    "Error proposing price:",
                                    error,
                                  );
                                  showAlert("Failed to propose price");
                                }
                              }}
                              disabled={isProposing || !proposalValue}
                              className="h-8 rounded-2xl text-xs font-semibold"
                              size="sm"
                            >
                              Propose Price
                            </Button>
                          </div>
                        )}

                        {/* Buyer: waiting for seller to accept */}
                        {isNegotiating && isBuyer && hasProposal && (
                          <div className="text-muted-foreground text-center text-xs italic">
                            Waiting for seller to accept...
                          </div>
                        )}

                        {/* Seller: accept or reject proposal */}
                        {isNegotiating && isSeller && hasProposal && (
                          <div className="flex gap-2">
                            <Button
                              onClick={async () => {
                                try {
                                  await acceptProposal({
                                    transactionId: txn.id,
                                  });
                                  showAlert(
                                    "Proposal accepted! Transaction completed.",
                                  );
                                } catch (error) {
                                  console.error(
                                    "Error accepting proposal:",
                                    error,
                                  );
                                  showAlert("Failed to accept proposal");
                                }
                              }}
                              disabled={isAccepting}
                              className="h-8 flex-1 rounded-2xl text-xs font-semibold"
                              size="sm"
                            >
                              Accept $
                              {parseFloat(txn.proposedPrice!).toFixed(2)}
                            </Button>
                            <Button
                              variant="outline"
                              onClick={async () => {
                                try {
                                  await rejectProposal({
                                    transactionId: txn.id,
                                  });
                                  showAlert("Proposal declined.");
                                } catch (error) {
                                  console.error(
                                    "Error declining proposal:",
                                    error,
                                  );
                                  showAlert("Failed to decline proposal");
                                }
                              }}
                              disabled={isRejecting || isAccepting}
                              className="h-8 flex-1 rounded-full text-xs font-semibold"
                              size="sm"
                            >
                              Decline
                            </Button>
                          </div>
                        )}

                        {/* Seller: waiting for buyer to propose */}
                        {isNegotiating && isSeller && !hasProposal && (
                          <div className="text-muted-foreground text-center text-xs italic">
                            Waiting for buyer&apos;s offer...
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
          {selectedConversation.transactions.length == 0 && (
            <div className="text-muted-foreground w-full text-center">
              No active transactions.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Messages Container */}
      <Card className="custom-card mb-4 flex min-h-[55vh] flex-1 flex-col overflow-hidden sm:mb-6 sm:min-h-[60vh]">
        <CardContent className="custom-card-content-wrap flex-1 overflow-y-auto">
          <div className="space-y-3 px-4 py-4 sm:space-y-4 sm:px-5">
            {messagesLoading && (
              <div className="text-accent py-8 text-center font-medium">
                Loading messages...
              </div>
            )}

            {!messagesLoading && (!messages || messages.length === 0) && (
              <div className="text-accent py-8 text-center font-medium">
                No messages yet. Start the conversation!
              </div>
            )}

            {!messagesLoading && messages && messages.length > 0 && (
              <div className="space-y-3 sm:space-y-4">
                {messages
                  .slice()
                  .reverse()
                  .map((message) => {
                    const isOwnMessage = message.authorId === currentUserId;
                    const isSystemMessage = message.authorId === null;
                    return (
                      <div
                        key={message.id}
                        className={`flex ${
                          isOwnMessage ? "justify-end" : "justify-start"
                        }`}
                      >
                        <div
                          onContextMenu={(e) =>
                            handleMessageContextMenu(
                              e,
                              message.id,
                              isOwnMessage,
                            )
                          }
                          className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs shadow-sm sm:max-w-[75%] sm:px-4 sm:py-3 sm:text-sm ${
                            isOwnMessage
                              ? "bg-[#E7F1FF] text-[#004B95]"
                              : isSystemMessage
                                ? "bg-input/50 text-foreground font-medium italic"
                                : "bg-gray-100 text-gray-800"
                          }`}
                        >
                          {!isOwnMessage &&
                            !isSystemMessage &&
                            message.author && (
                              <div className="mb-1 text-xs font-semibold">
                                {message.author.displayName}
                              </div>
                            )}
                          <div className="text-sm whitespace-pre-wrap">
                            {message.content}
                          </div>
                          <div
                            className={`mt-2 text-[10px] sm:text-xs ${
                              isOwnMessage
                                ? "text-[#004B95]/70"
                                : "text-muted-foreground"
                            }`}
                          >
                            {formatTimestamp(message.createdAt)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </CardContent>

        {/* Message Input */}
        <div className="custom-card-content-wrap border-t">
          <div className="space-y-2 px-4 py-3 sm:px-5 sm:py-4">
            <div className="flex gap-2">
              <Textarea
                value={messageContent}
                onChange={(e) => setMessageContent(e.target.value)}
                onKeyDown={handleKeyPress}
                placeholder="Type a message..."
                className="max-h-[120px] min-h-[60px] flex-1 resize-none"
                disabled={isSending}
              />
              <Button
                onClick={handleSendMessage}
                disabled={isSending || !messageContent.trim()}
                className="gap-2"
              >
                <Send className="h-4 w-4" />
                Send
              </Button>
            </div>
            <p className="text-muted-foreground text-xs">
              Press Enter to send, Shift+Enter for new line
            </p>
          </div>
        </div>
      </Card>

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="bg-popover fixed z-50 rounded-md border py-1 shadow-md"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => handleDeleteMessage(contextMenu.messageId)}
            className="hover:bg-accent text-destructive w-full px-4 py-2 text-left text-sm"
          >
            Delete Message
          </button>
        </div>
      )}
    </div>
  );
}

// Date formatter
const fmtD1 = (d: Date) => {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${min}`;
};

const fmtD2 = (d: Date) => {
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${min}`;
};

const readableConvStatus = (txn: ConversationTransaction): string => {
  if (new Date(txn.swipe.endTime) < new Date()) return "Expired";
  switch (txn.status) {
    case "completed":
      if (new Date(txn.swipe.startTime) <= new Date()) return "Active";
      return "Purchased";
    case "initiated":
      return "Negotiating";
  }
  return txn.status;
};

const readableConvStatusStyle = (txn: ConversationTransaction): string => {
  const now = new Date();

  if (new Date(txn.swipe.endTime) < now) {
    return "bg-red-100 text-red-800 border border-red-200 dark:bg-red-500/20 dark:text-red-100 dark:border-red-500/40";
  }

  switch (txn.status) {
    case "completed":
      if (new Date(txn.swipe.startTime) <= now) {
        // Active
        return "bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-100 dark:border-emerald-500/40";
      }
      // Purchased, future
      return "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-100 dark:border-emerald-500/30";

    case "initiated":
      return "bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-500/20 dark:text-amber-100 dark:border-amber-500/40";

    default:
      return "bg-muted text-foreground border border-border dark:border-input/60";
  }
};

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
