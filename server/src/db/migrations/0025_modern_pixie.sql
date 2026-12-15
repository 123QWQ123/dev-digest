CREATE TABLE "eval_case_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"case_id" uuid NOT NULL,
	"agent_id" uuid,
	"status" text NOT NULL,
	"config_snapshot" jsonb NOT NULL,
	"case_snapshot" jsonb NOT NULL,
	"pass" boolean,
	"found" boolean,
	"violated" boolean,
	"got_findings" integer,
	"actual_findings" jsonb,
	"dropped" jsonb,
	"no_repo_context" boolean DEFAULT false NOT NULL,
	"error" text,
	"cost_usd" double precision,
	"duration_ms" integer,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "eval_case_checks_status_check" CHECK ("eval_case_checks"."status" IN ('running', 'done', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "eval_case_checks" ADD CONSTRAINT "eval_case_checks_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eval_case_checks" ADD CONSTRAINT "eval_case_checks_case_id_eval_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."eval_cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eval_case_checks" ADD CONSTRAINT "eval_case_checks_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "eval_case_checks_one_running_uq" ON "eval_case_checks" USING btree ("case_id") WHERE "eval_case_checks"."status" = 'running';--> statement-breakpoint
CREATE INDEX "eval_case_checks_case_started_idx" ON "eval_case_checks" USING btree ("case_id","started_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "eval_case_checks_agent_idx" ON "eval_case_checks" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "eval_case_checks_workspace_idx" ON "eval_case_checks" USING btree ("workspace_id");