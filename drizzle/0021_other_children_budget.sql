ALTER TABLE "other_children" ADD COLUMN "estuda" text;--> statement-breakpoint
ALTER TABLE "other_children" ADD COLUMN "escola_nome" text;--> statement-breakpoint
ALTER TABLE "other_children" ADD COLUMN "escola_mensalidade" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "other_children" ADD COLUMN "trabalha" boolean;--> statement-breakpoint
ALTER TABLE "other_children" ADD COLUMN "renda_mensal" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "other_children" ADD COLUMN "mora_com_familia" boolean;--> statement-breakpoint
ALTER TABLE "other_children" ADD CONSTRAINT "other_children_estuda_check" CHECK ("other_children"."estuda" in ('nao', 'publica', 'particular'));