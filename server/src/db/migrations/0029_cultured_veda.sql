ALTER TABLE "ci_runs" ADD COLUMN "manifest_sha" text;--> statement-breakpoint
ALTER TABLE "ci_runs" ADD COLUMN "runner_version" text;--> statement-breakpoint
ALTER TABLE "ci_runs" ADD COLUMN "node_version" text;