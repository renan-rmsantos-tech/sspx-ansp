import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import { ScholarshipForm } from "@/app/form/_components/scholarship-form";
import { SERIES_OPTIONS } from "@/app/form/_components/form-types";
import * as formActions from "@/app/form/_actions/form-actions";
import { withServerActions } from "./helpers/server-actions";

const render = withServerActions(formActions);

const mockSubmitApplication = vi.fn();
const mockSaveDraft = vi.fn();

vi.mock("@/app/form/_actions/form-actions", () => ({
  createUploadUrl: vi.fn().mockResolvedValue({
    url: "https://example.com/upload",
    path: "drafts/acc-1/abc/doc/file.pdf",
  }),
  submitApplication: (...args: unknown[]) => mockSubmitApplication(...args),
  saveApplicationDraft: (...args: unknown[]) => mockSaveDraft(...args),
}));

async function uploadAll(skip = 0) {
  const file = new File(["x"], "doc.pdf", { type: "application/pdf" });
  for (const input of screen.getAllByTestId("upload-input").slice(skip)) {
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
  }
}

async function fillStep1({ skipOptionalDocuments = false } = {}) {
  fireEvent.change(screen.getByTestId("escola-select"), {
    target: { value: "Colégio São José" },
  });
  fireEvent.change(screen.getByTestId("pai-nome"), {
    target: { value: "João Silva" },
  });
  fireEvent.change(screen.getByTestId("pai-rg"), {
    target: { value: "12.345.678-9" },
  });
  fireEvent.change(screen.getByTestId("pai-cpf"), {
    target: { value: "529.982.247-25" },
  });
  fireEvent.change(screen.getByTestId("pai-profissao"), {
    target: { value: "Engenheiro" },
  });
  fireEvent.change(screen.getByTestId("mae-nome"), {
    target: { value: "Maria Silva" },
  });
  fireEvent.change(screen.getByTestId("mae-cpf"), {
    target: { value: "529.982.247-25" },
  });
  fireEvent.change(screen.getByTestId("mae-profissao"), {
    target: { value: "Professora" },
  });
  fireEvent.change(screen.getByTestId("endereco"), {
    target: { value: "Rua A, 123" },
  });
  fireEvent.change(screen.getByTestId("cep"), {
    target: { value: "13250-000" },
  });
  fireEvent.change(screen.getByTestId("telefone"), {
    target: { value: "(11) 99999-9999" },
  });
  fireEvent.change(screen.getByTestId("email"), {
    target: { value: "joao@email.com" },
  });
  // Documentos obrigatórios do passo 1 (RG do pai/mãe, certidão, comprovante).
  // Os dois primeiros campos são a declaração de vaga e a carta do padre, opcionais.
  await uploadAll(skipOptionalDocuments ? 2 : 0);
}

async function fillStep2() {
  fireEvent.change(screen.getByTestId("aluno-nome-0"), {
    target: { value: "Pedro Silva" },
  });
  fireEvent.change(screen.getByTestId("aluno-cpf-0"), {
    target: { value: "529.982.247-25" },
  });
  fireEvent.change(screen.getByTestId("aluno-serie-0"), {
    target: { value: SERIES_OPTIONS[0] },
  });
  fireEvent.change(screen.getByTestId("aluno-mensalidade-0"), {
    target: { value: "1000" },
  });
  // Upload obrigatório: RG/CPF e certidão de nascimento do aluno.
  const file = new File(["x"], "doc.pdf", { type: "application/pdf" });
  const uploads = screen.getAllByTestId("upload-input");
  for (const input of uploads) {
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
  }
  // desconto_solicitado já vem preenchido com "0".
}

async function fillStep3() {
  fireEvent.change(screen.getByTestId("pessoas-domicilio"), {
    target: { value: "4" },
  });
  // Upload obrigatório: extrato do Imposto de Renda.
  const file = new File(["x"], "ir.pdf", { type: "application/pdf" });
  await act(async () => {
    fireEvent.change(screen.getByTestId("upload-input"), {
      target: { files: [file] },
    });
  });
}

async function fillStep4() {
  // Upload obrigatório: ao menos um extrato bancário.
  const file = new File(["x"], "extrato.pdf", { type: "application/pdf" });
  await act(async () => {
    fireEvent.change(screen.getByTestId("upload-input"), {
      target: { files: [file] },
    });
  });
}

function fillStep5() {
  // As 10 indicações de benfeitores são obrigatórias (nome + e-mail válido).
  for (let i = 0; i < 10; i++) {
    fireEvent.change(screen.getByTestId(`benfeitor-nome-${i}`), {
      target: { value: `Benfeitor ${i + 1}` },
    });
    fireEvent.change(screen.getByTestId(`benfeitor-email-${i}`), {
      target: { value: `benfeitor${i + 1}@exemplo.com` },
    });
  }
}

async function navigateToStep(n: number) {
  await fillStep1();
  fireEvent.click(screen.getByTestId("btn-next"));
  if (n <= 2) return;
  await fillStep2();
  fireEvent.click(screen.getByTestId("btn-next"));
  if (n <= 3) return;
  await fillStep3();
  fireEvent.click(screen.getByTestId("btn-next"));
  if (n <= 4) return;
  await fillStep4();
  fireEvent.click(screen.getByTestId("btn-next"));
  if (n <= 5) return;
  fillStep5();
  fireEvent.click(screen.getByTestId("btn-next"));
}

describe("ScholarshipForm", () => {
  beforeEach(() => {
    mockSubmitApplication.mockReset();
    // Uploads dos documentos do aluno usam fetch (PUT no storage).
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true } as Response)
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders step 1 initially with progress bar at step 1", () => {
    render(<ScholarshipForm />);
    expect(screen.getByTestId("step-1")).toBeInTheDocument();
    expect(screen.getByText("1. Dados dos Pais")).toBeInTheDocument();
    expect(screen.getByText("Etapa 1 de 6")).toBeInTheDocument();
  });

  it("validates step 1 required fields before allowing next", () => {
    render(<ScholarshipForm />);
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-1")).toBeInTheDocument();
    expect(screen.getAllByText("Campo obrigatório").length).toBeGreaterThan(0);
  });

  it("requires choosing a school on step 1", async () => {
    render(<ScholarshipForm />);
    await fillStep1();
    fireEvent.change(screen.getByTestId("escola-select"), { target: { value: "" } });
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-1")).toBeInTheDocument();
    expect(screen.getByTestId("escola-select")).toHaveAttribute("aria-invalid", "true");
  });

  it("advances to step 2 when step 1 is valid", async () => {
    render(<ScholarshipForm />);
    await fillStep1();
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-2")).toBeInTheDocument();
  });

  it("advances without the school vacancy declaration and the priest's letter, which are optional", async () => {
    render(<ScholarshipForm />);
    expect(screen.getByText("Declaração de vaga do colégio").parentElement).toHaveTextContent("(opcional)");
    expect(screen.getByText("Carta de recomendação do padre").parentElement).toHaveTextContent("(opcional)");
    await fillStep1({ skipOptionalDocuments: true });
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-2")).toBeInTheDocument();
  });

  it("step 1 dynamic add/remove for other children", () => {
    render(<ScholarshipForm />);
    expect(screen.queryByTestId("remove-child")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("add-child"));
    expect(screen.getByTestId("remove-child")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("remove-child"));
    expect(screen.queryByTestId("remove-child")).not.toBeInTheDocument();
  });

  it("step 2 auto-calculates total tuition from student mensalidade values", async () => {
    render(<ScholarshipForm />);
    await fillStep1();
    fireEvent.click(screen.getByTestId("btn-next"));

    fireEvent.change(screen.getByTestId("aluno-mensalidade-0"), {
      target: { value: "1500" },
    });
    expect(screen.getByTestId("total-sem")).toHaveTextContent("R$ 1500,00");
  });

  it("step 2 dynamic add/remove for students updates totals", async () => {
    render(<ScholarshipForm />);
    await fillStep1();
    fireEvent.click(screen.getByTestId("btn-next"));

    fireEvent.change(screen.getByTestId("aluno-mensalidade-0"), {
      target: { value: "1000" },
    });
    fireEvent.click(screen.getByTestId("add-student"));
    fireEvent.change(screen.getByTestId("aluno-mensalidade-1"), {
      target: { value: "800" },
    });
    expect(screen.getByTestId("total-sem")).toHaveTextContent("R$ 1800,00");

    const removeButtons = screen.getAllByTestId("remove-student");
    fireEvent.click(removeButtons[1]);
    expect(screen.getByTestId("total-sem")).toHaveTextContent("R$ 1000,00");
  });

  it("step 3 auto-sums income fields", async () => {
    render(<ScholarshipForm />);
    await navigateToStep(3);

    fireEvent.change(screen.getByTestId("renda-pai"), {
      target: { value: "3000" },
    });
    fireEvent.change(screen.getByTestId("renda-mae"), {
      target: { value: "2000" },
    });
    fireEvent.change(screen.getByTestId("renda-outros"), {
      target: { value: "500" },
    });
    expect(screen.getByTestId("total-renda")).toHaveTextContent("R$ 5500,00");
  });

  it("step 4 auto-sums expense fields", async () => {
    render(<ScholarshipForm />);
    await navigateToStep(4);

    fireEvent.change(screen.getByTestId("desp-aluguel"), {
      target: { value: "1200" },
    });
    fireEvent.change(screen.getByTestId("desp-servicos"), {
      target: { value: "300" },
    });
    expect(screen.getByTestId("total-despesas")).toHaveTextContent(
      "R$ 1500,00"
    );
  });

  it("step 4 financial notes show in the review and are sent trimmed", async () => {
    mockSubmitApplication.mockResolvedValue({ success: true, id: "test-id" });
    render(<ScholarshipForm />);
    await navigateToStep(4);

    const notes = screen.getByLabelText(/Observações financeiras/);
    expect(notes).toHaveAttribute("maxLength", "1000");
    fireEvent.change(notes, { target: { value: "  Renda do pai varia todo mês.  " } });
    expect(screen.getByText("32/1000")).toBeInTheDocument();

    await fillStep4();
    fireEvent.click(screen.getByTestId("btn-next"));
    fillStep5();
    fireEvent.click(screen.getByTestId("btn-next"));

    expect(screen.getByTestId("review-obs-financeiras")).toHaveTextContent("Renda do pai varia todo mês.");
    fireEvent.click(screen.getByTestId("aceite-checkbox"));
    fireEvent.click(screen.getByTestId("contribution-checkbox"));
    fireEvent.click(screen.getByTestId("confidentiality-checkbox"));
    fireEvent.click(screen.getByTestId("btn-submit"));

    await waitFor(() => expect(mockSubmitApplication).toHaveBeenCalledTimes(1));
    expect(mockSubmitApplication.mock.calls[0][0]).toMatchObject({
      observacoes_financeiras: "Renda do pai varia todo mês.",
    });
  });

  it("step 6 leaves the financial notes out of the review when blank", async () => {
    render(<ScholarshipForm />);
    await navigateToStep(6);
    expect(screen.queryByTestId("review-obs-financeiras")).not.toBeInTheDocument();
  });

  it("step 5 dynamic add/remove for vehicles", async () => {
    render(<ScholarshipForm />);
    await navigateToStep(5);

    expect(screen.queryByTestId("remove-vehicle")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("add-vehicle"));
    expect(screen.getByTestId("remove-vehicle")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("remove-vehicle"));
    expect(screen.queryByTestId("remove-vehicle")).not.toBeInTheDocument();
  });

  it("step 6 renders read-only summary of all entered data", async () => {
    render(<ScholarshipForm />);
    await navigateToStep(6);

    const summary = screen.getByTestId("review-summary");
    expect(summary).toHaveTextContent("Colégio São José");
    expect(summary).toHaveTextContent("João Silva");
    expect(summary).toHaveTextContent("Maria Silva");
    expect(summary).toHaveTextContent("Rua A, 123");
    expect(summary).toHaveTextContent("Pedro Silva");
  });

  it("step 6 blocks submission if legal declaration checkbox is unchecked", async () => {
    render(<ScholarshipForm />);
    await navigateToStep(6);

    fireEvent.click(screen.getByTestId("btn-submit"));
    expect(screen.getByTestId("aceite-error")).toBeInTheDocument();
    expect(mockSubmitApplication).not.toHaveBeenCalled();
  });

  it("complete form flow: submit → success screen displayed", async () => {
    mockSubmitApplication.mockResolvedValue({ success: true, id: "test-id" });

    render(<ScholarshipForm />);
    await navigateToStep(6);

    fireEvent.click(screen.getByTestId("aceite-checkbox"));
    fireEvent.click(screen.getByTestId("contribution-checkbox"));
    fireEvent.click(screen.getByTestId("confidentiality-checkbox"));
    fireEvent.click(screen.getByTestId("btn-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("success-screen")).toBeInTheDocument();
    });
    expect(mockSubmitApplication).toHaveBeenCalledTimes(1);
    expect(mockSubmitApplication.mock.calls[0][0]).toMatchObject({
      carta_recomendacao: ["drafts/acc-1/abc/doc/file.pdf"],
    });
  });

  it("step validation prevents advancing with missing required fields", async () => {
    render(<ScholarshipForm />);
    await fillStep1();
    fireEvent.click(screen.getByTestId("btn-next"));
    await fillStep2();
    fireEvent.click(screen.getByTestId("btn-next"));

    // Step 3 - try to advance without pessoas_domicilio
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-3")).toBeInTheDocument();
    expect(screen.getAllByText("Campo obrigatório").length).toBeGreaterThan(0);
  });

  it("step 1 requires profissão, CEP and a valid e-mail", async () => {
    render(<ScholarshipForm />);
    // advancing with everything empty stays on step 1
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-1")).toBeInTheDocument();
    expect(screen.getByTestId("pai-profissao")).toHaveClass("border-danger");
    expect(screen.getByTestId("mae-profissao")).toHaveClass("border-danger");
    expect(screen.getByTestId("cep")).toHaveClass("border-danger");

    // an invalid e-mail is rejected
    await fillStep1();
    fireEvent.change(screen.getByTestId("email"), {
      target: { value: "nao-e-email" },
    });
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-1")).toBeInTheDocument();
    expect(screen.getByText("E-mail inválido")).toBeInTheDocument();
  });

  it("step 1 requires nome, CPF, birth date and schooling for each other child", async () => {
    render(<ScholarshipForm />);
    await fillStep1();
    fireEvent.click(screen.getByTestId("add-child"));
    fireEvent.click(screen.getByTestId("btn-next"));

    expect(screen.getByTestId("step-1")).toBeInTheDocument();
    expect(screen.getByTestId("filho-nome-0")).toHaveClass("border-danger");
    expect(screen.getByTestId("filho-estuda-0")).toHaveClass("border-danger");

    // fill the child → advances
    fireEvent.change(screen.getByTestId("filho-nome-0"), {
      target: { value: "Lucas Silva" },
    });
    fireEvent.change(screen.getByTestId("filho-cpf-0"), {
      target: { value: "529.982.247-25" },
    });
    fireEvent.change(screen.getByTestId("filho-nascimento-0"), {
      target: { value: "2015-05-10" },
    });
    fireEvent.change(screen.getByTestId("filho-estuda-0"), {
      target: { value: "publica" },
    });
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-2")).toBeInTheDocument();
  });

  it("step 1 asks a working adult child for the income and whether they live at home", async () => {
    render(<ScholarshipForm />);
    await fillStep1();
    fireEvent.click(screen.getByTestId("add-child"));
    fireEvent.change(screen.getByTestId("filho-nome-0"), { target: { value: "Clara Silva" } });
    fireEvent.change(screen.getByTestId("filho-cpf-0"), { target: { value: "529.982.247-25" } });
    fireEvent.change(screen.getByTestId("filho-nascimento-0"), {
      target: { value: `${new Date().getFullYear() - 20}-01-01` },
    });
    fireEvent.change(screen.getByTestId("filho-estuda-0"), { target: { value: "nao" } });
    fireEvent.change(screen.getByTestId("filho-trabalha-0"), { target: { value: "sim" } });
    fireEvent.click(screen.getByTestId("btn-next"));

    expect(screen.getByTestId("step-1")).toBeInTheDocument();
    expect(screen.getByTestId("filho-renda-mensal-0")).toHaveClass("border-danger");
    expect(screen.getByTestId("filho-mora-com-familia-0")).toHaveClass("border-danger");

    fireEvent.change(screen.getByTestId("filho-renda-mensal-0"), { target: { value: "2.100,00" } });
    fireEvent.change(screen.getByTestId("filho-mora-com-familia-0"), { target: { value: "sim" } });
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-2")).toBeInTheDocument();
  });

  it("step 5 blocks advancing until all 10 benefactors are filled", async () => {
    render(<ScholarshipForm />);
    await navigateToStep(5);

    // Try to advance with no benefactors filled
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-5")).toBeInTheDocument();
    expect(screen.getByTestId("benfeitor-nome-0")).toHaveClass("border-danger");

    // Fill all 10 → advances to step 6
    fillStep5();
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-6")).toBeInTheDocument();
  });

  it("step 2 requires all student fields and documents, discount defaults to 0", async () => {
    render(<ScholarshipForm />);
    await fillStep1();
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-2")).toBeInTheDocument();

    // discount comes pre-filled with 0
    expect(screen.getByTestId("desconto-pct")).toHaveValue(0);

    // advancing with an empty student stays on step 2 with errors (incl. uploads)
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-2")).toBeInTheDocument();
    expect(screen.getByTestId("aluno-cpf-0")).toHaveClass("border-danger");
    expect(screen.getByTestId("aluno-serie-0")).toHaveClass("border-danger");
    expect(screen.getByTestId("aluno-mensalidade-0")).toHaveClass("border-danger");
    // mensagem padrão de obrigatoriedade aparece (inclui os uploads)
    expect(screen.getAllByText("Campo obrigatório").length).toBeGreaterThan(3);

    // fully filling the student (incl. uploads) lets it advance
    await fillStep2();
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-3")).toBeInTheDocument();
  });

  it("step 3 requires the income tax statement upload", async () => {
    render(<ScholarshipForm />);
    await navigateToStep(3);

    // fill pessoas but leave the IR upload empty → stays on step 3
    fireEvent.change(screen.getByTestId("pessoas-domicilio"), {
      target: { value: "4" },
    });
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-3")).toBeInTheDocument();
    expect(screen.getAllByText("Campo obrigatório").length).toBeGreaterThan(0);

    // upload the statement → advances to step 4
    const file = new File(["x"], "ir.pdf", { type: "application/pdf" });
    await act(async () => {
      fireEvent.change(screen.getByTestId("upload-input"), {
        target: { files: [file] },
      });
    });
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-4")).toBeInTheDocument();
  });

  it("step 4 requires a bank statement but not the expense amounts", async () => {
    render(<ScholarshipForm />);
    await navigateToStep(4);

    // advancing without any bank statement (and no expense amounts) stays on step 4
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-4")).toBeInTheDocument();
    expect(screen.getByText("Campo obrigatório")).toBeInTheDocument();

    // uploading a statement (expense amounts left blank) lets it advance
    await fillStep4();
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-5")).toBeInTheDocument();
  });

  it("step 5 requires marca, modelo and ano when a vehicle is added", async () => {
    render(<ScholarshipForm />);
    await navigateToStep(5);

    fillStep5();
    fireEvent.click(screen.getByTestId("add-vehicle"));
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-5")).toBeInTheDocument();
    expect(screen.getByTestId("veiculo-marca-0")).toHaveClass("border-danger");

    fireEvent.change(screen.getByTestId("veiculo-marca-0"), {
      target: { value: "Fiat" },
    });
    fireEvent.change(screen.getByTestId("veiculo-modelo-0"), {
      target: { value: "Uno" },
    });
    fireEvent.change(screen.getByTestId("veiculo-ano-0"), {
      target: { value: "2015" },
    });
    fireEvent.click(screen.getByTestId("btn-next"));
    expect(screen.getByTestId("step-6")).toBeInTheDocument();
  });


it("bloqueia envio enquanto os dois novos checks não forem aceitos", async () => {
  render(<ScholarshipForm />);
  await navigateToStep(6);
  fireEvent.click(screen.getByTestId("aceite-checkbox"));
  fireEvent.click(screen.getByTestId("btn-submit"));
  expect(mockSubmitApplication).not.toHaveBeenCalled();
  fireEvent.click(screen.getByTestId("contribution-checkbox"));
  fireEvent.click(screen.getByTestId("btn-submit"));
  expect(mockSubmitApplication).not.toHaveBeenCalled();
});

});

describe("ScholarshipForm draft autosave", () => {
  beforeEach(() => mockSaveDraft.mockReset());
  afterEach(() => cleanup());

  it("saves the edited data and step after a pause and tells the family", async () => {
    mockSaveDraft.mockResolvedValue({ success: true, savedAt: "2026-11-17T15:32:00.000Z" });
    render(<ScholarshipForm autosave />);

    fireEvent.change(screen.getByTestId("pai-nome"), { target: { value: "João Silva" } });

    await waitFor(() => expect(mockSaveDraft).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(mockSaveDraft.mock.calls[0][0]).toMatchObject({ pai_nome: "João Silva" });
    expect(mockSaveDraft.mock.calls[0][1]).toBe(1);
    await waitFor(() => expect(screen.getByTestId("draft-status")).toHaveTextContent("Rascunho salvo em 17/11, 12:32"));
  });

  it("does not save on open and shows a failure message", async () => {
    mockSaveDraft.mockResolvedValue({ success: false, error: "Sua sessão expirou. Entre novamente para continuar." });
    render(<ScholarshipForm autosave initialSavedAt="2026-11-16T10:00:00.000Z" />);
    expect(screen.getByTestId("draft-status")).toHaveTextContent("Rascunho salvo em 16/11, 07:00");

    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(mockSaveDraft).not.toHaveBeenCalled();

    fireEvent.change(screen.getByTestId("pai-nome"), { target: { value: "João" } });
    await waitFor(() => expect(screen.getByTestId("draft-status")).toHaveTextContent("Sua sessão expirou"), { timeout: 3000 });
  });

  it("does not autosave without the autosave flag", async () => {
    render(<ScholarshipForm />);
    fireEvent.change(screen.getByTestId("pai-nome"), { target: { value: "João" } });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(mockSaveDraft).not.toHaveBeenCalled();
    expect(screen.queryByTestId("draft-status")).not.toBeInTheDocument();
  });
});

describe("ScholarshipForm student uploads", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("keeps both student documents when their uploads finish at the same time", async () => {
    // Os dois PUTs ficam pendentes e terminam juntos, depois das duas seleções.
    const pending: Array<() => void> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => pending.push(() => resolve({ ok: true } as Response))))
    );
    render(<ScholarshipForm initialStep={2} />);

    const file = new File(["x"], "doc.pdf", { type: "application/pdf" });
    const inputs = screen.getAllByTestId("upload-input");
    await act(async () => {
      fireEvent.change(inputs[0], { target: { files: [file] } });
    });
    await act(async () => {
      fireEvent.change(inputs[1], { target: { files: [file] } });
    });
    await waitFor(() => expect(pending).toHaveLength(2));
    await act(async () => {
      pending.forEach((finish) => finish());
    });

    await waitFor(() => expect(screen.queryByText("Enviando...")).not.toBeInTheDocument());
    expect(screen.getAllByText("doc.pdf")).toHaveLength(2);
  });
});
