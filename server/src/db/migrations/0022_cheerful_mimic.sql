CREATE INDEX "eval_cases_pr_idx" ON "eval_cases" USING btree ("pr_id");--> statement-breakpoint
CREATE INDEX "eval_datasets_workspace_idx" ON "eval_datasets" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "eval_runs_workspace_started_idx" ON "eval_runs" USING btree ("workspace_id","started_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "eval_cases" ADD CONSTRAINT "eval_cases_kind_check" CHECK ("eval_cases"."kind" IN ('must_find', 'must_not_flag'));--> statement-breakpoint
ALTER TABLE "eval_cases" ADD CONSTRAINT "eval_cases_status_check" CHECK ("eval_cases"."status" IN ('draft', 'confirmed'));--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_status_check" CHECK ("eval_runs"."status" IN ('running', 'done', 'failed'));