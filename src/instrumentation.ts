export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getServerEnv } = await import("@/lib/env");
    try {
      getServerEnv();
    } catch (e) {
      // Fail loud in production; warn in development so local demos still boot.
      if (process.env.NODE_ENV === "production") throw e;
      console.warn("[PropOS env]", e instanceof Error ? e.message : e);
    }

    // Serverless hosts should set JOBS_DISABLED=true and call /api/cron/tick instead.
    if (process.env.JOBS_DISABLED !== "true") {
      const { startJobRunner } = await import("@/lib/jobs");
      startJobRunner();
    }
  }
}
