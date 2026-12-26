ALTER TABLE "memory" ADD COLUMN "status" text DEFAULT 'draft' NOT NULL;--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "author" text;--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "origin" text;--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "origin_ref" text;--> statement-breakpoint
CREATE UNIQUE INDEX "memory_ws_origin_uq" ON "memory" USING btree ("workspace_id","origin","origin_ref");