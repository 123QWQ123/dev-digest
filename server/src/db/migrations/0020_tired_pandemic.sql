ALTER TABLE "repos" ADD COLUMN "last_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "last_synced_sha" text;