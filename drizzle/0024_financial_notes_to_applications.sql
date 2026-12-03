ALTER TABLE "applications" ADD COLUMN "observacoes_financeiras" text;--> statement-breakpoint
-- O campo saiu do cadastro de benfeitor. As notas já escritas passam para
-- "Observações" do mesmo benfeitor antes de a coluna ser apagada.
UPDATE "donor_pledges"
SET "observacoes" = CASE
  WHEN "observacoes" IS NULL OR btrim("observacoes") = ''
    THEN 'Observações financeiras: ' || btrim("observacoes_financeiras")
  ELSE "observacoes" || E'\n\nObservações financeiras: ' || btrim("observacoes_financeiras")
END
WHERE "observacoes_financeiras" IS NOT NULL AND btrim("observacoes_financeiras") <> '';--> statement-breakpoint
ALTER TABLE "donor_pledges" DROP COLUMN "observacoes_financeiras";
