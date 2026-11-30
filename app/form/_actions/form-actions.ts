"use server";

import { randomUUID } from "crypto";
import { and, asc, desc, eq, gt, inArray, isNull, lte, gte } from "drizzle-orm";
import { db } from "@/lib/db";
import { getApplicant } from "@/lib/auth/applicant-session";
import {
  applicationDrafts,
  applications,
  benefactors,
  documentRequests,
  collaboration,
  documents,
  otherChildren,
  schoolYears,
  students,
  vehicles,
} from "@/lib/db/schema";
import { applicationValues, insertFamilyRows, studentValues } from "@/lib/applications/application-rows";
import { getStorage, guessMimeType } from "@/lib/storage";
import { createTicket } from "@/lib/storage/tickets";
import {
  applicationSubmissionSchema,
  applicationUpdateSchema,
  type ApplicationSubmission,
} from "@/lib/validations/application-schema";

interface SchoolYear {
  id: string;
  nome: string;
  data_inicio: string;
  data_fim: string;
  ativo: boolean;
}

const UPLOAD_TICKET_TTL_SECONDS = 30 * 60;
const SCHOLARSHIP_UPLOAD_CATEGORIES = new Set([
  "declaracao_vaga", "carta_recomendacao", "rg_pai", "rg_mae", "certidao", "comprovante_endereco",
  "extrato_ir", "extrato_bancario",
  // Documento reenviado para atender uma pendência pedida pela equipe.
  "pendencia",
]);
const MAX_REQUESTED_FILES = 5;
const isScholarshipUploadCategory = (category: string) =>
  SCHOLARSHIP_UPLOAD_CATEGORIES.has(category) || /^(rg_aluno|certidao_nascimento)_\d+$/.test(category);

/** Limite do JSON do rascunho; o formulário completo ocupa poucos kB. */
const MAX_DRAFT_BYTES = 256 * 1024;
const NOT_LOGGED_IN = "Sua sessão expirou. Entre novamente para continuar.";

/** Pasta dos arquivos de rascunho de uma conta; nunca é apagada pela limpeza de 48 h de `pending/`. */
function draftUploadPrefix(accountId: string): string {
  return `drafts/${accountId}/`;
}

function pathsMatchCategory(paths: string[], prefix: string, category: string, seen: Set<string>) {
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const expression = new RegExp(`^${escape(prefix)}[^/]+/${escape(category)}/[^/]+$`);
  return paths.every((path) => expression.test(path) && !seen.has(path) && (seen.add(path), true));
}

/**
 * Cada campo de documento do formulário: a categoria do ticket de upload, a
 * categoria gravada em `documents` e, nos documentos de aluno, a posição do
 * aluno em `data.alunos`.
 */
interface DocumentSlot {
  paths: string[];
  upload: string;
  categoria: string;
  student: number | null;
}

function documentSlots(data: ApplicationSubmission): DocumentSlot[] {
  const family = (paths: string[], upload: string, categoria = upload): DocumentSlot => ({
    paths,
    upload,
    categoria,
    student: null,
  });
  return [
    family(data.declaracao_vaga, "declaracao_vaga"),
    family(data.carta_recomendacao, "carta_recomendacao"),
    family(data.pai.documentos, "rg_pai"),
    family(data.mae.documentos, "rg_mae"),
    family(data.certidao_casamento, "certidao", "certidao_casamento"),
    family(data.comprovante_endereco, "comprovante_endereco"),
    family(data.extrato_ir, "extrato_ir"),
    family(data.extratos_bancarios, "extrato_bancario"),
    ...data.alunos.flatMap((student, index): DocumentSlot[] => [
      { paths: student.documento_identidade, upload: `rg_aluno_${index}`, categoria: "rg_aluno", student: index },
      { paths: student.certidao_nascimento, upload: `certidao_nascimento_${index}`, categoria: "certidao_nascimento", student: index },
    ]),
  ];
}

/** Categorias de `documents` que o formulário mostra e, na edição, pode remover. */
const FORM_FAMILY_CATEGORIES = new Set([
  "declaracao_vaga", "carta_recomendacao", "rg_pai", "rg_mae", "certidao_casamento",
  "comprovante_endereco", "extrato_ir", "extrato_bancario",
]);
const FORM_STUDENT_CATEGORIES = new Set(["rg_aluno", "certidao_nascimento"]);

function validateDocumentCategories(data: ApplicationSubmission, prefix: string): boolean {
  const seen = new Set<string>();
  return documentSlots(data).every((slot) => pathsMatchCategory(slot.paths, prefix, slot.upload, seen));
}

interface StoredDocument {
  storage_path: string;
  categoria: string;
  student_id: string | null;
}

/**
 * Na edição, cada caminho é um arquivo novo da pasta de rascunho da conta ou
 * um documento original já gravado nesta solicitação, no mesmo campo (e no
 * mesmo aluno) de onde veio.
 */
function validateEditedDocuments(
  data: ApplicationSubmission,
  prefix: string,
  stored: Map<string, StoredDocument>
): boolean {
  const seen = new Set<string>();
  return documentSlots(data).every((slot) =>
    slot.paths.every((path) => {
      const kept = stored.get(path);
      if (!kept) return pathsMatchCategory([path], prefix, slot.upload, seen);
      if (seen.has(path)) return false;
      seen.add(path);
      const studentId = slot.student === null ? null : (data.alunos[slot.student]?.id ?? null);
      return kept.categoria === slot.categoria && (slot.student === null || (studentId !== null && kept.student_id === studentId));
    })
  );
}

// Data de hoje em São Paulo como "YYYY-MM-DD". O container roda em UTC; sem o
// fuso explícito a janela de inscrição fecharia 3 horas mais cedo no último dia.
function todayInSaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
}

function isWithinWindow(year: { data_inicio: string; data_fim: string }) {
  const today = todayInSaoPaulo();
  return today >= year.data_inicio && today <= year.data_fim;
}

export async function getActiveSchoolYear(): Promise<{
  open: boolean;
  year?: SchoolYear;
  upcomingYear?: SchoolYear;
}> {
  const year = await db.query.schoolYears.findFirst({
    where: and(lte(schoolYears.data_inicio, todayInSaoPaulo()), gte(schoolYears.data_fim, todayInSaoPaulo())),
    orderBy: [asc(schoolYears.data_inicio), asc(schoolYears.id)],
  });

  if (year && isWithinWindow(year)) {
    return { open: true, year };
  }

  const upcomingYear = await db.query.schoolYears.findFirst({
    where: gt(schoolYears.data_inicio, todayInSaoPaulo()),
    orderBy: [asc(schoolYears.data_inicio), asc(schoolYears.id)],
  });

  return {
    open: false,
    ...(year ? { year } : {}),
    ...(upcomingYear ? { upcomingYear } : {}),
  };
}

function uploadTicket(prefix: string, filename: string, category: string) {
  const sanitized = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!sanitized || sanitized === "." || sanitized === "..") return { error: "Nome de arquivo inválido." };
  const path = `${prefix}${randomUUID()}/${category}/${sanitized}`;
  const ticket = createTicket(path, "upload", UPLOAD_TICKET_TTL_SECONDS);
  return { url: `/api/uploads?ticket=${encodeURIComponent(ticket)}`, path };
}

/**
 * Emite um ticket de upload anônimo, só para o comprovante do benfeitor. O
 * caminho de destino é escolhido aqui e viaja dentro do ticket, então o
 * cliente não consegue gravar em outro lugar.
 */
export async function createUploadUrl(
  filename: string,
  category: string
): Promise<{ url: string; path: string } | { error: string }> {
  try {
    if (category !== "recibo_pagamento") return { error: "Categoria de documento inválida." };
    return uploadTicket("pending/", filename, category);
  } catch {
    return { error: "Erro ao gerar URL de upload. Tente novamente." };
  }
}

/**
 * Ticket de upload dos documentos da bolsa. Exige o solicitante logado e grava
 * na pasta de rascunho da conta, que só essa conta consegue enviar.
 */
export async function createApplicantUploadUrl(
  filename: string,
  category: string
): Promise<{ url: string; path: string } | { error: string }> {
  try {
    const applicant = await getApplicant();
    if (!applicant) return { error: NOT_LOGGED_IN };
    if (!isScholarshipUploadCategory(category)) return { error: "Categoria de documento inválida." };
    return uploadTicket(draftUploadPrefix(applicant.id), filename, category);
  } catch {
    return { error: "Erro ao gerar URL de upload. Tente novamente." };
  }
}

async function activeYearInWindow() {
  const year = await db.query.schoolYears.findFirst({
    columns: { id: true, data_inicio: true, data_fim: true },
    where: and(lte(schoolYears.data_inicio, todayInSaoPaulo()), gte(schoolYears.data_fim, todayInSaoPaulo())),
    orderBy: [asc(schoolYears.data_inicio), asc(schoolYears.id)],
  });
  return year && isWithinWindow(year) ? year : null;
}

/** Salva o rascunho do formulário (dados e etapa) da conta logada no ano aberto. */
export async function saveApplicationDraft(
  data: unknown,
  currentStep: number
): Promise<{ success: true; savedAt: string } | { success: false; error: string }> {
  const applicant = await getApplicant();
  if (!applicant) return { success: false, error: NOT_LOGGED_IN };
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { success: false, error: "Rascunho inválido." };
  }
  if (Buffer.byteLength(JSON.stringify(data)) > MAX_DRAFT_BYTES) {
    return { success: false, error: "Rascunho grande demais para ser salvo." };
  }
  const step = Math.min(Math.max(Math.trunc(Number(currentStep) || 1), 1), 6);

  try {
    const year = await activeYearInWindow();
    if (!year) return { success: false, error: "O período de inscrição não está aberto no momento." };

    const submitted = await db.query.applications.findFirst({
      columns: { id: true },
      where: and(eq(applications.applicant_account_id, applicant.id), eq(applications.school_year_id, year.id)),
    });
    if (submitted) return { success: false, error: "Sua solicitação já foi enviada." };

    const savedAt = new Date().toISOString();
    await db
      .insert(applicationDrafts)
      .values({ account_id: applicant.id, school_year_id: year.id, data, current_step: step, updated_at: savedAt })
      .onConflictDoUpdate({
        target: [applicationDrafts.account_id, applicationDrafts.school_year_id],
        set: { data, current_step: step, updated_at: savedAt },
      });
    return { success: true, savedAt };
  } catch (error) {
    console.error("[saveApplicationDraft] falha:", error instanceof Error ? error.message : error);
    return { success: false, error: "Não foi possível salvar o rascunho." };
  }
}

export async function submitApplication(
  input: ApplicationSubmission
): Promise<{ success: boolean; id?: string; errors?: Record<string, string[]> }> {
  const result = applicationSubmissionSchema.safeParse(input);

  if (!result.success) {
    return { success: false, errors: validationErrors(result.error.issues) };
  }

  const data = result.data;

  const applicant = await getApplicant();
  if (!applicant) return { success: false, errors: { _form: [NOT_LOGGED_IN] } };

  // Só aceita arquivos da pasta de rascunho da própria conta.
  if (!validateDocumentCategories(data, draftUploadPrefix(applicant.id))) {
    return { success: false, errors: { _form: ["Os documentos enviados não correspondem às categorias exigidas."] } };
  }

  // Revalida a janela aqui: a Server Action pode ser chamada diretamente,
  // sem passar pela página que já faz essa checagem.
  const activeYear = await activeYearInWindow();
  if (!activeYear) {
    return {
      success: false,
      errors: {
        _form: ["O período de inscrição não está aberto no momento."],
      },
    };
  }

  const alreadySubmitted = await db.query.applications.findFirst({
    columns: { id: true },
    where: and(eq(applications.applicant_account_id, applicant.id), eq(applications.school_year_id, activeYear.id)),
  });
  if (alreadySubmitted) {
    return { success: false, errors: { _form: ["Sua solicitação deste ano letivo já foi enviada."] } };
  }

  try {
    const saved = await db.transaction(async (tx) => {
      const [application] = await tx
        .insert(applications)
        .values({
          school_year_id: activeYear.id,
          applicant_account_id: applicant.id,
          ...applicationValues(data),
        })
        .returning({ id: applications.id });

      const id = application.id;

      const insertedStudents = await tx
        .insert(students)
        .values(data.alunos.map((s) => ({ application_id: id, ...studentValues(s) })))
        .returning({ id: students.id, nome: students.nome });

      await insertFamilyRows(tx, id, data);

      const documentRows = collectDocumentRows(data, id, insertedStudents);
      await fillDocumentSizes(documentRows);

      if (documentRows.length > 0) {
        await tx.insert(documents).values(documentRows);
      }

      await tx
        .delete(applicationDrafts)
        .where(and(eq(applicationDrafts.account_id, applicant.id), eq(applicationDrafts.school_year_id, activeYear.id)));

      return { id, documentRows };
    });

    // Só depois do commit os arquivos saem de pending/: se a transação
    // falhar, nada foi movido e não sobram arquivos órfãos.
    await moveFilesToApplication(saved.documentRows, saved.id);

    return { success: true, id: saved.id };
  } catch (error) {
    console.error(
      "[submitApplication] falha ao salvar:",
      error instanceof Error ? error.message : error
    );
    return {
      success: false,
      errors: {
        _form: ["Erro ao salvar a solicitação. Tente novamente."],
      },
    };
  }
}

function validationErrors(issues: Array<{ path: PropertyKey[]; message: string }>): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    if (!fieldErrors[path]) fieldErrors[path] = [];
    fieldErrors[path].push(issue.message);
  }
  return fieldErrors;
}

const NOT_EDITABLE = "Sua solicitação já foi analisada e não pode mais ser alterada.";

/**
 * Edição da solicitação enviada pela conta logada, enquanto ela está
 * pendente. Regrava todos os dados do formulário na mesma solicitação: os
 * alunos mantêm o id (pendências e documentos continuam ligados a eles), e os
 * documentos originais que a família removeu saem do banco e do storage. Os
 * arquivos reenviados para pendências não passam pelo formulário e ficam.
 */
export async function updateApplication(
  input: ApplicationSubmission
): Promise<{ success: boolean; id?: string; errors?: Record<string, string[]> }> {
  const result = applicationUpdateSchema.safeParse(input);
  if (!result.success) return { success: false, errors: validationErrors(result.error.issues) };
  const data = result.data;

  const applicant = await getApplicant();
  if (!applicant) return { success: false, errors: { _form: [NOT_LOGGED_IN] } };

  try {
    const application = await db.query.applications.findFirst({
      columns: { id: true, status: true },
      with: {
        students: { columns: { id: true } },
        documents: {
          columns: { storage_path: true, categoria: true, student_id: true },
          where: isNull(documents.document_request_id),
        },
      },
      where: eq(applications.applicant_account_id, applicant.id),
      orderBy: desc(applications.data_envio),
    });
    if (!application) return { success: false, errors: { _form: ["Solicitação não encontrada."] } };
    if (application.status !== "pendente") return { success: false, errors: { _form: [NOT_EDITABLE] } };

    const existingStudents = new Set(application.students.map((student) => student.id));
    const keptStudents = data.alunos.flatMap((aluno) => (aluno.id ? [aluno.id] : []));
    if (keptStudents.some((id) => !existingStudents.has(id)) || new Set(keptStudents).size !== keptStudents.length) {
      return { success: false, errors: { _form: ["Os alunos da solicitação mudaram. Recarregue a página e tente de novo."] } };
    }

    // Só os documentos que o formulário mostrou podem ser removidos por ele.
    const stored = new Map(
      application.documents
        .filter(
          (doc) =>
            FORM_FAMILY_CATEGORIES.has(doc.categoria) ||
            (FORM_STUDENT_CATEGORIES.has(doc.categoria) && doc.student_id !== null && existingStudents.has(doc.student_id))
        )
        .map((doc) => [doc.storage_path, doc])
    );
    if (!validateEditedDocuments(data, draftUploadPrefix(applicant.id), stored)) {
      return { success: false, errors: { _form: ["Os documentos enviados não correspondem às categorias exigidas."] } };
    }

    const keptPaths = new Set(documentSlots(data).flatMap((slot) => slot.paths));
    const removed = [...stored.keys()].filter((path) => !keptPaths.has(path));

    const saved = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(applications)
        .set({ ...applicationValues(data), atualizada_em: new Date().toISOString() })
        .where(and(eq(applications.id, application.id), eq(applications.status, "pendente")))
        .returning({ id: applications.id });
      if (!updated) return null;
      const id = updated.id;

      const dropped = [...existingStudents].filter((studentId) => !keptStudents.includes(studentId));
      if (dropped.length > 0) {
        await tx.delete(students).where(and(eq(students.application_id, id), inArray(students.id, dropped)));
      }
      const studentRows: Array<{ id: string }> = [];
      for (const aluno of data.alunos) {
        if (aluno.id) {
          await tx.update(students).set(studentValues(aluno)).where(and(eq(students.id, aluno.id), eq(students.application_id, id)));
          studentRows.push({ id: aluno.id });
        } else {
          const [created] = await tx
            .insert(students)
            .values({ application_id: id, ...studentValues(aluno) })
            .returning({ id: students.id });
          studentRows.push(created);
        }
      }

      await tx.delete(otherChildren).where(eq(otherChildren.application_id, id));
      await tx.delete(vehicles).where(eq(vehicles.application_id, id));
      await tx.delete(collaboration).where(eq(collaboration.application_id, id));
      await tx.delete(benefactors).where(eq(benefactors.application_id, id));
      await insertFamilyRows(tx, id, data);

      if (removed.length > 0) {
        await tx
          .delete(documents)
          .where(and(eq(documents.application_id, id), isNull(documents.document_request_id), inArray(documents.storage_path, removed)));
      }
      const newRows = collectDocumentRows(data, id, studentRows).filter((row) => !stored.has(row.storage_path));
      await fillDocumentSizes(newRows);
      if (newRows.length > 0) await tx.insert(documents).values(newRows);

      return { id, newRows };
    });
    if (!saved) return { success: false, errors: { _form: [NOT_EDITABLE] } };

    await moveFilesToApplication(saved.newRows, saved.id);
    // Documento sensível que a família trocou não fica guardado sem uso.
    const storage = getStorage();
    for (const path of removed) {
      await storage.remove(path).catch((error: unknown) => {
        console.error("[updateApplication] falha ao apagar arquivo removido:", error instanceof Error ? error.message : error);
      });
    }

    return { success: true, id: saved.id };
  } catch (error) {
    console.error("[updateApplication] falha ao salvar:", error instanceof Error ? error.message : error);
    return { success: false, errors: { _form: ["Erro ao salvar as alterações. Tente novamente."] } };
  }
}

/**
 * Reenvio de um documento pendente pela família logada: grava os arquivos
 * como documentos novos da solicitação, ligados à pendência, e marca a
 * pendência como reenviada. Os documentos anteriores continuam guardados.
 */
export async function submitRequestedDocument(
  requestId: string,
  paths: string[]
): Promise<{ success: true } | { success: false; error: string }> {
  const applicant = await getApplicant();
  if (!applicant) return { success: false, error: NOT_LOGGED_IN };

  const unique = new Set(paths);
  if (!Array.isArray(paths) || paths.length === 0) return { success: false, error: "Envie pelo menos um arquivo." };
  if (paths.length > MAX_REQUESTED_FILES || unique.size !== paths.length) {
    return { success: false, error: `Envie no máximo ${MAX_REQUESTED_FILES} arquivos.` };
  }
  if (!pathsMatchCategory(paths, draftUploadPrefix(applicant.id), "pendencia", new Set())) {
    return { success: false, error: "Arquivo inválido. Envie o documento novamente." };
  }

  try {
    const request = await db.query.documentRequests.findFirst({
      columns: { id: true, status: true, categoria: true, student_id: true, application_id: true },
      with: { application: { columns: { id: true, applicant_account_id: true } } },
      where: eq(documentRequests.id, requestId),
    });
    if (!request || request.application.applicant_account_id !== applicant.id) {
      return { success: false, error: "Pendência não encontrada." };
    }
    if (request.status !== "aberta") return { success: false, error: "Este documento já foi reenviado." };

    const rows: DocumentRow[] = paths.map((path) => ({
      application_id: request.application_id,
      categoria: request.categoria,
      student_id: request.student_id,
      storage_path: path,
      nome_arquivo: path.split("/").pop() || path,
      mime_type: guessMimeType(path),
      tamanho_bytes: 0,
      document_request_id: request.id,
    }));
    await fillDocumentSizes(rows);

    const saved = await db.transaction(async (tx) => {
      const [changed] = await tx
        .update(documentRequests)
        .set({ status: "reenviada", resubmitted_at: new Date().toISOString() })
        .where(and(eq(documentRequests.id, request.id), eq(documentRequests.status, "aberta")))
        .returning({ id: documentRequests.id });
      if (!changed) return false;
      await tx.insert(documents).values(rows);
      return true;
    });
    if (!saved) return { success: false, error: "Este documento já foi reenviado." };

    await moveFilesToApplication(rows, request.application_id);
    return { success: true };
  } catch (error) {
    console.error("[submitRequestedDocument] falha:", error instanceof Error ? error.message : error);
    return { success: false, error: "Não foi possível enviar o documento. Tente novamente." };
  }
}

interface DocumentRow {
  application_id: string;
  categoria: string;
  student_id: string | null;
  storage_path: string;
  nome_arquivo: string;
  mime_type: string;
  tamanho_bytes: number;
  document_request_id?: string | null;
}

// `students[i]` é o aluno `data.alunos[i]`: `RETURNING` preserva a ordem do
// insert — casar por nome vincularia errado alunos homônimos.
function collectDocumentRows(
  data: ApplicationSubmission,
  appId: string,
  students: Array<{ id: string }>
): DocumentRow[] {
  return documentSlots(data).flatMap((slot) =>
    slot.paths.map((path) => ({
      application_id: appId,
      categoria: slot.categoria,
      student_id: slot.student === null ? null : (students[slot.student]?.id ?? null),
      storage_path: path,
      nome_arquivo: path.split("/").pop() || path,
      mime_type: guessMimeType(path),
      tamanho_bytes: 0,
    }))
  );
}

async function fillDocumentSizes(documentRows: DocumentRow[]) {
  const storage = getStorage();

  for (const doc of documentRows) {
    const size = await storage.size(doc.storage_path);
    if (!size || size <= 0) {
      throw new Error("Documento obrigatório não foi enviado");
    }
    doc.tamanho_bytes = size;
  }
}

/**
 * Move os arquivos de `drafts/{conta}/{uuid}/` para `applications/{id}/{uuid}/`
 * depois do commit e atualiza a linha correspondente. Se um move ou update
 * falhar, a linha mantém o caminho de origem — o admin lê o arquivo pelo
 * caminho gravado, então o documento segue acessível.
 */
async function moveFilesToApplication(
  documentRows: DocumentRow[],
  appId: string
) {
  const storage = getStorage();

  for (const doc of documentRows) {
    if (!doc.storage_path.startsWith("drafts/")) continue;

    const [, , uploadId, ...relativeParts] = doc.storage_path.split("/");
    const newPath = `applications/${appId}/${uploadId}/${relativeParts.join("/")}`;

    try {
      await storage.move(doc.storage_path, newPath);
      await db
        .update(documents)
        .set({ storage_path: newPath })
        .where(eq(documents.storage_path, doc.storage_path));
      doc.storage_path = newPath;
    } catch {
      // Mantém o caminho de origem: o documento segue acessível de lá.
    }
  }
}
