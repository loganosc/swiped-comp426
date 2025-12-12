/**
 * NutriAI – Ask Ramses.
 */

import { useState, useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/utils/trpc/api";
import { SendHorizonal } from "lucide-react";

export default function NutriAI() {
  const [messages, setMessages] = useState<
    { role: "user" | "assistant"; content: string }[]
  >([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const chatRef = useRef<HTMLDivElement>(null);

  // NutriAI tRPC API
  const askNutri = api.nutriAi.ask.useMutation();

  useEffect(() => {
    chatRef.current?.scrollTo({
      top: chatRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);
  const handleSubmit = async () => {
    if (!input.trim() || loading) return;

    const userMsg = { role: "user" as const, content: input };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      // FIXED: send { message }, not { question }
      const result = await askNutri.mutateAsync({
        messages: [...messages, userMsg],
      });

      // FIXED: use result.reply, not result.answer
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: result.reply ?? "I'm not sure about that!",
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Sorry, I had trouble answering that. Try again!",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex w-full flex-col items-center p-4 sm:p-6">
      <div className="w-full max-w-3xl space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="text-center">
          <h1 className="main-title">NutriAI</h1>
          <p className="subheader">Ask NutriAI your nutritional questions</p>
        </div>

        {/* Chat Container */}
        <Card className="custom-card h-[calc(100vh-200px)] sm:h-[65vh]">
          <div
            ref={chatRef}
            className="flex-1 space-y-3 overflow-y-auto pr-2 sm:space-y-4"
          >
            {messages.length === 0 && !loading && (
              <p className="text-muted-foreground mt-12 mb-4 text-center text-sm font-medium sm:mt-20">
                Ask any question to get started!
              </p>
            )}

            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs sm:max-w-[75%] sm:px-4 sm:py-3 sm:text-sm ${
                    msg.role === "user"
                      ? "bg-[#E7F1FF] text-[#004B95]"
                      : "bg-gray-100 text-gray-800"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {loading && (
              <div className="mt-2 flex justify-start">
                <div className="flex gap-2 rounded-2xl bg-gray-100 px-4 py-3 text-gray-500">
                  <span className="animate-bounce">•</span>
                  <span className="animate-bounce delay-150">•</span>
                  <span className="animate-bounce delay-300">•</span>
                </div>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <div className="mt-3 sm:mt-4">
            <div className="flex items-center gap-2 sm:gap-3">
              <Input
                placeholder="Ask your nutritional questions here!"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                className="text(var--muted-foreground) h-11 rounded-2xl border-2 px-4 text-sm font-medium"
              />
              <Button
                onClick={handleSubmit}
                disabled={loading || !input.trim()}
                className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#2A81CA] hover:bg-[#1569B0] sm:h-12 sm:w-12"
              >
                <SendHorizonal className="h-4 w-4 text-white sm:h-5 sm:w-5" />
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
