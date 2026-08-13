/**
 * Tiered RSS source configuration (BC-01).
 *
 *   Tier 0 — Lab-direct sources (highest priority, protected)
 *   Tier 1 — Practitioner / media sources
 *   Tier 2 — Quirky / community sources
 *
 * RSK-10: this list may be incomplete; add missing tier-1 URLs before
 * production. Feeds can also be overridden at runtime via the FEEDS_JSON env
 * var (a JSON array of {name,url,tier}), which is how tests inject fixtures.
 */
import type { SourceTier } from "@/lib/types";

export interface FeedSource {
  name: string;
  url: string;
  tier: SourceTier;
}

const DEFAULT_FEEDS: FeedSource[] = [
  // --- Tier 0: lab-direct ---
  { name: "OpenAI Blog", url: "https://openai.com/blog/rss.xml", tier: 0 },
  { name: "Google DeepMind Blog", url: "https://deepmind.google/blog/rss.xml", tier: 0 },
  { name: "Google AI Blog", url: "https://blog.google/technology/ai/rss/", tier: 0 },
  { name: "Meta AI Blog", url: "https://ai.meta.com/blog/rss/", tier: 0 },
  { name: "Microsoft Research Blog", url: "https://www.microsoft.com/en-us/research/feed/", tier: 0 },

  // --- Tier 1: practitioner / media ---
  { name: "The Batch (DeepLearning.AI)", url: "https://www.deeplearning.ai/the-batch/rss/", tier: 1 },
  { name: "Hugging Face Blog", url: "https://huggingface.co/blog/feed.xml", tier: 1 },
  { name: "MIT Technology Review — AI", url: "https://www.technologyreview.com/topic/artificial-intelligence/feed", tier: 1 },
  { name: "Ars Technica — AI", url: "https://arstechnica.com/ai/feed/", tier: 1 },
  { name: "VentureBeat — AI", url: "https://venturebeat.com/category/ai/feed/", tier: 1 },
  { name: "Simon Willison's Weblog", url: "https://simonwillison.net/atom/everything/", tier: 1 },

  // --- Tier 2: quirky / community ---
  { name: "Hacker News (front page)", url: "https://hnrss.org/frontpage", tier: 2 },
  { name: "r/MachineLearning", url: "https://www.reddit.com/r/MachineLearning/.rss", tier: 2 },
];

export function getFeedSources(): FeedSource[] {
  const override = process.env.FEEDS_JSON;
  if (override && override.trim() !== "") {
    try {
      const parsed = JSON.parse(override) as FeedSource[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      // Fall through to defaults on malformed override.
    }
  }
  return DEFAULT_FEEDS;
}
