CREATE TABLE "project_context_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"repo_id" uuid NOT NULL,
	"agent_id" uuid,
	"skill_id" uuid,
	"path" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "project_context_attachments_owner_path_uq" UNIQUE NULLS NOT DISTINCT("repo_id","agent_id","skill_id","path"),
	CONSTRAINT "project_context_attachments_one_owner_check" CHECK (num_nonnulls("project_context_attachments"."agent_id", "project_context_attachments"."skill_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "project_context_attachments" ADD CONSTRAINT "project_context_attachments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_context_attachments" ADD CONSTRAINT "project_context_attachments_repo_id_repos_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_context_attachments" ADD CONSTRAINT "project_context_attachments_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_context_attachments" ADD CONSTRAINT "project_context_attachments_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_context_attachments_agent_idx" ON "project_context_attachments" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "project_context_attachments_skill_idx" ON "project_context_attachments" USING btree ("skill_id");--> statement-breakpoint
CREATE INDEX "project_context_attachments_repo_idx" ON "project_context_attachments" USING btree ("repo_id");