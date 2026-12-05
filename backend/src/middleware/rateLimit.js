import rateLimit from "express-rate-limit";
import { config } from "../config/index.js";

const options = (windowMs, limit, message) => ({
  windowMs,
  limit,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message },
});

// General limit for every /api route
export const apiLimiter = rateLimit(
  options(config.rateLimit.windowMs, config.rateLimit.max, "Too many requests, please try again later."),
);

// Stricter limit for expensive routes (LLM calls, embedding uploads)
export const heavyLimiter = rateLimit(
  options(config.rateLimit.llmWindowMs, config.rateLimit.llmMax, "Too many requests, please slow down."),
);
