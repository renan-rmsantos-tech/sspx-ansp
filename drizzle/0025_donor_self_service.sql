CREATE TABLE "donor_access_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "donor_pledge_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pledge_id" uuid NOT NULL,
	"actor" text NOT NULL,
	"field" text NOT NULL,
	"old_value" text,
	"new_value" text,
	"effective_from" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "donor_pledge_changes_actor_check" CHECK ("donor_pledge_changes"."actor" in ('donor', 'admin')),
	CONSTRAINT "donor_pledge_changes_effective_from_check" CHECK ("donor_pledge_changes"."effective_from" is null or "donor_pledge_changes"."effective_from" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
ALTER TABLE "donor_pledge_changes" ADD CONSTRAINT "donor_pledge_changes_pledge_id_donor_pledges_id_fk" FOREIGN KEY ("pledge_id") REFERENCES "public"."donor_pledges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "donor_access_tokens_hash_idx" ON "donor_access_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "donor_access_tokens_email_idx" ON "donor_access_tokens" USING btree ("email","created_at");--> statement-breakpoint
CREATE INDEX "donor_pledge_changes_pledge_idx" ON "donor_pledge_changes" USING btree ("pledge_id","created_at");--> statement-breakpoint
CREATE INDEX "donor_pledges_email_lower_idx" ON "donor_pledges" USING btree (lower("email"));