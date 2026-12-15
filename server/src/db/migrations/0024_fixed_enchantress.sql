UPDATE "eval_cases" SET "input_diff" = '' WHERE "input_diff" IS NULL;--> statement-breakpoint
ALTER TABLE "eval_cases" ALTER COLUMN "input_diff" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "eval_cases_workspace_idx" ON "eval_cases" USING btree ("workspace_id");