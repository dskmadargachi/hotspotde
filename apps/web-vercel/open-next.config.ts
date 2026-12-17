import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// The portal has no ISR / time-based revalidation: pages are static or fully
// dynamic (force-dynamic API routes), so the read-only static-assets cache is
// enough and no R2 bucket / Durable Object queue is needed. If ISR is added
// later, switch to r2-incremental-cache + do-queue (needs an R2 bucket).
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
  enableCacheInterception: true,
});
