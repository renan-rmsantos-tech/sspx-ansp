CREATE TABLE "clarification_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"pergunta" text NOT NULL,
	"resposta" text,
	"status" text DEFAULT 'aberta' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"notified_at" timestamp with time zone,
	"answered_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	CONSTRAINT "clarification_requests_status_check" CHECK ("clarification_requests"."status" in ('aberta', 'respondida', 'resolvida', 'cancelada')),
	CONSTRAINT "clarification_requests_pergunta_check" CHECK (char_length("clarification_requests"."pergunta") between 1 and 1000),
	CONSTRAINT "clarification_requests_resposta_check" CHECK ("clarification_requests"."resposta" is null or char_length("clarification_requests"."resposta") between 1 and 2000)
);
--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "atualizada_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "clarification_requests" ADD CONSTRAINT "clarification_requests_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clarification_requests" ADD CONSTRAINT "clarification_requests_created_by_admin_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clarification_requests" ADD CONSTRAINT "clarification_requests_resolved_by_admin_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clarification_requests_application_idx" ON "clarification_requests" USING btree ("application_id","created_at");