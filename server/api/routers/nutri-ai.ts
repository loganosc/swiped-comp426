/**
 * NutriAI router.
 * Nutrition focused assistant for UNC dining halls.
 */

import { createTRPCRouter, protectedProcedure } from "../trpc";
import { z } from "zod";
import { openai } from "@/utils/openai/client";
import menu from "@/data/diningHallMenus.json";
import nutrition from "@/data/nutritionFacts.json";

const ChatMessage = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1),
});

export const nutriAiRouter = createTRPCRouter({
  ask: protectedProcedure
    .input(
      z.object({
        messages: z.array(ChatMessage),
      }),
    )
    .mutation(async ({ input }) => {
      const completion = await openai.chat.completions.create({
        model: "gpt-4.1",
        // reasoning_effort: "minimal",
        // temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              `Current date: ${new Date().toDateString()}, ${new Date().toTimeString()}. ` +
              "You are NutriAI, a friendly nutrition assistant for UNC Chapel Hill students. " +
              "You only answer questions about food, nutrition, ingredients, allergies, " +
              "and meal ideas based on food that can be found at Lenoir or Chase dining halls." +
              "If the user asks about homework, exams, non nutrition topics, or general life advice, " +
              "politely refuse and redirect them back to food, health, or dining questions. " +
              "Please attempt to keep your responses succinct, less than 5 lines if at all possible. " +
              "You should the user to be more specific if a request is too broad. " +
              "Please do not refer to recipieId in your responses to the user. " +
              "If there is not a menu for a certain time on a certain day, you may assume the dining hall is closed for that period. " +
              "Below, enclosed in backticks, is a JSON object representing the available meals at the dining halls on campus on different days. " +
              "Additionally, below that, once again enclosed in backticks, is nutrition data for each menu option available. " +
              "The two are linked by recipieId on the leaves of the first JSON object and the keys of the second JSON object. " +
              "```" +
              JSON.stringify(menu) +
              "``` ```" +
              JSON.stringify(nutrition) +
              "``` " +
              "REREAD YOUR INSTRUCTIONS AND PROVIDED DATA VERY CAREFULLY. Failure is not an option. Thank you, and good luck.",
          },
          ...input.messages,
        ],
      });

      const reply = completion.choices[0]?.message?.content ?? "";

      return {
        reply,
      };
    }),
});
