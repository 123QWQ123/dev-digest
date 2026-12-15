ALTER TABLE "eval_runs" ADD COLUMN "owner_kind" text DEFAULT 'agent' NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "skill_id" uuid;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "skill_version" integer;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "host_agent_id" uuid;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "host_agent_name" text;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "host_agent_version" integer;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_host_agent_id_agents_id_fk" FOREIGN KEY ("host_agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "eval_runs_one_running_skill_uq" ON "eval_runs" USING btree ("skill_id") WHERE "eval_runs"."status" = 'running';--> statement-breakpoint
CREATE INDEX "eval_runs_skill_started_idx" ON "eval_runs" USING btree ("skill_id","started_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "eval_runs_host_agent_idx" ON "eval_runs" USING btree ("host_agent_id");--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_owner_kind_check" CHECK ("eval_runs"."owner_kind" IN ('agent', 'skill'));