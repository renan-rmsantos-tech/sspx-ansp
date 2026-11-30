"use server";

import { and, eq } from "drizzle-orm";
import { applicationValues, insertFamilyRows, studentValues } from "@/lib/applications/application-rows";
import { requireCapability } from "@/lib/auth/authorization";
import { BYPASS_USER, isAuthBypass } from "@/lib/auth/bypass";
import { db } from "@/lib/db";
import { applications, benefactors, collaboration, otherChildren, students, vehicles } from "@/lib/db/schema";
import { applicationStaffUpdateSchema } from "@/lib/validations/application-schema";

export type ApplicationDataResult = { success: true } | { success: false; error: string; issues?: string[] };

const NOT_EDITABLE = "A solicitação já foi decidida; os dados não podem mais ser alterados.";

const SECTION_LABELS: Record<string, string> = {
  escola: "Escola",
  endereco: "Endereço",
  telefone: "Telefone",
  email: "E-mail",
  desconto_solicitado: "Desconto solicitado",
};
const FIELD_LABELS: Record<string, string> = {
  "pai.cpf": "CPF do pai",
  "mae.cpf": "CPF da mãe",
  "renda.pessoas": "Pessoas no domicílio",
};
const LIST_LABELS: Record<string, string> = {
  alunos: "Aluno",
  outros_filhos: "Outro filho",
  veiculos: "Veículo",
  indicacao_benfeitores: "Benfeitor",
};

/** Mensagem de validação com o campo, para a equipe achar o que corrigir. */
function describeIssue(path: PropertyKey[], message: string): string {
  const key = path.map(String).join(".");
  const [head, index] = path;
  const label =
    FIELD_LABELS[key] ??
    (typeof head === "string" && LIST_LABELS[head] && typeof index === "number"
      ? `${LIST_LABELS[head]} ${index + 1}`
      : typeof head === "string"
        ? SECTION_LABELS[head]
        : undefined);
  return label ? `${label}: ${message}` : message;
}

/**
 * Correção dos dados de uma solicitação pendente pela administração. Grava
 * tudo o que a família preencheu, exceto os documentos, que a equipe só pode
 * pedir de novo. Os alunos são os já gravados: incluir um aluno exigiria os
 * documentos dele, e excluir deixaria os documentos sem dono.
 */
export async function updateApplicationData(applicationId: string, input: unknown): Promise<ApplicationDataResult> {
  const staff = await requireCapability("applications:edit");

  const parsed = applicationStaffUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: "Revise os campos indicados.",
      issues: [...new Set(parsed.error.issues.map((issue) => describeIssue(issue.path, issue.message)))],
    };
  }
  const data = parsed.data;

  try {
    const application = await db.query.applications.findFirst({
      columns: { id: true, status: true },
      with: { students: { columns: { id: true } } },
      where: eq(applications.id, applicationId),
    });
    if (!application) return { success: false, error: "Solicitação não encontrada." };
    if (application.status !== "pendente") return { success: false, error: NOT_EDITABLE };

    const stored = new Set(application.students.map((student) => student.id));
    const sent = data.alunos.map((aluno) => aluno.id);
    if (sent.length !== stored.size || new Set(sent).size !== sent.length || sent.some((id) => !stored.has(id))) {
      return { success: false, error: "Os alunos da solicitação mudaram. Recarregue a página e tente de novo." };
    }

    const saved = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(applications)
        .set({
          ...applicationValues(data),
          editada_pela_equipe_em: new Date().toISOString(),
          // O usuário fictício do AUTH_BYPASS não existe em admin_users.
          editada_pela_equipe_por: isAuthBypass() && staff.id === BYPASS_USER.id ? null : staff.id,
        })
        .where(and(eq(applications.id, applicationId), eq(applications.status, "pendente")))
        .returning({ id: applications.id });
      if (!updated) return false;

      for (const aluno of data.alunos) {
        await tx
          .update(students)
          .set(studentValues(aluno))
          .where(and(eq(students.id, aluno.id), eq(students.application_id, applicationId)));
      }

      await tx.delete(otherChildren).where(eq(otherChildren.application_id, applicationId));
      await tx.delete(vehicles).where(eq(vehicles.application_id, applicationId));
      await tx.delete(collaboration).where(eq(collaboration.application_id, applicationId));
      await tx.delete(benefactors).where(eq(benefactors.application_id, applicationId));
      await insertFamilyRows(tx, applicationId, data);
      return true;
    });
    if (!saved) return { success: false, error: NOT_EDITABLE };

    return { success: true };
  } catch (error) {
    console.error("[updateApplicationData] falha:", error instanceof Error ? error.message : error);
    return { success: false, error: "Não foi possível salvar as alterações. Tente novamente." };
  }
}
