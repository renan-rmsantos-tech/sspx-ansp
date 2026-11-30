import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { Step1Applicant } from "@/app/form/_components/step-1-applicant";
import { EMPTY_OTHER_CHILD, INITIAL_FORM_DATA } from "@/app/form/_components/form-types";
import type { FormData } from "@/app/form/_components/form-types";
import { ESCOLAS } from "@/lib/data/escolas";

vi.mock("@/app/form/_actions/form-actions", () => ({
  createUploadUrl: vi.fn().mockResolvedValue({
    url: "https://example.com/upload",
    path: "pending/abc/rg_pai/file.pdf",
  }),
}));

function renderStep1(overrides: Partial<FormData> = {}, errors: Record<string, string> = {}) {
  const data = { ...INITIAL_FORM_DATA, ...overrides };
  const onChange = vi.fn();
  render(<Step1Applicant data={data} onChange={onChange} errors={errors} />);
  return { onChange };
}

describe("Step1Applicant", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders all required parent fields", () => {
    renderStep1();
    expect(screen.getByTestId("pai-nome")).toBeInTheDocument();
    expect(screen.getByTestId("pai-rg")).toBeInTheDocument();
    expect(screen.getByTestId("pai-cpf")).toBeInTheDocument();
    expect(screen.getByTestId("mae-nome")).toBeInTheDocument();
    expect(screen.getByTestId("mae-cpf")).toBeInTheDocument();
    expect(screen.getByTestId("endereco")).toBeInTheDocument();
    expect(screen.getByTestId("telefone")).toBeInTheDocument();
  });

  it("renders section titles", () => {
    renderStep1();
    expect(screen.getByText("Dados dos Solicitantes")).toBeInTheDocument();
    expect(screen.getByText("Outros Filhos")).toBeInTheDocument();
  });

  it("lets the family choose one of the participating schools", () => {
    const { onChange } = renderStep1();
    const select = screen.getByTestId("escola-select") as HTMLSelectElement;
    expect(select).toBeEnabled();
    expect(select.value).toBe("");
    expect(Array.from(select.options).map((o) => o.value)).toEqual(["", ...ESCOLAS]);
    fireEvent.change(select, { target: { value: "Colégio São Bernardo - Niterói" } });
    expect(onChange).toHaveBeenCalledWith({ escola: "Colégio São Bernardo - Niterói" });
  });

  it("shows the school error", () => {
    renderStep1({}, { escola: "Campo obrigatório" });
    expect(screen.getByTestId("escola-select")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Campo obrigatório")).toBeInTheDocument();
  });

  it("updates pai_nome on change", () => {
    const { onChange } = renderStep1();
    fireEvent.change(screen.getByTestId("pai-nome"), {
      target: { value: "João" },
    });
    expect(onChange).toHaveBeenCalledWith({ pai_nome: "João" });
  });

  it("adds a child entry", () => {
    const { onChange } = renderStep1();
    fireEvent.click(screen.getByTestId("add-child"));
    expect(onChange).toHaveBeenCalledWith({
      outros_filhos: [EMPTY_OTHER_CHILD],
    });
  });

  it("removes a child entry", () => {
    const { onChange } = renderStep1({
      outros_filhos: [
        { ...EMPTY_OTHER_CHILD, nome: "Ana", nascimento: "2010-01-01" },
        { ...EMPTY_OTHER_CHILD, nome: "Bruno", nascimento: "2012-05-05" },
      ],
    });
    const removeButtons = screen.getAllByTestId("remove-child");
    fireEvent.click(removeButtons[0]);
    expect(onChange).toHaveBeenCalledWith({
      outros_filhos: [{ ...EMPTY_OTHER_CHILD, nome: "Bruno", nascimento: "2012-05-05" }],
    });
  });

  it("updates child nome field", () => {
    const { onChange } = renderStep1({
      outros_filhos: [EMPTY_OTHER_CHILD],
    });
    fireEvent.change(screen.getByTestId("filho-nome-0"), {
      target: { value: "Ana" },
    });
    expect(onChange).toHaveBeenCalledWith({
      outros_filhos: [{ ...EMPTY_OTHER_CHILD, nome: "Ana" }],
    });
  });

  it("asks where a child studies and records the answer", () => {
    const { onChange } = renderStep1({ outros_filhos: [EMPTY_OTHER_CHILD] });
    fireEvent.change(screen.getByTestId("filho-estuda-0"), { target: { value: "publica" } });
    expect(onChange).toHaveBeenCalledWith({
      outros_filhos: [{ ...EMPTY_OTHER_CHILD, estuda: "publica" }],
    });
  });

  it("asks the school name and tuition only for a private school", () => {
    renderStep1({ outros_filhos: [{ ...EMPTY_OTHER_CHILD, estuda: "nao" }] });
    expect(screen.queryByTestId("filho-escola-nome-0")).not.toBeInTheDocument();
    expect(screen.queryByTestId("filho-escola-mensalidade-0")).not.toBeInTheDocument();
    cleanup();

    renderStep1({ outros_filhos: [{ ...EMPTY_OTHER_CHILD, estuda: "publica" }] });
    expect(screen.getByTestId("filho-escola-nome-0")).toBeInTheDocument();
    expect(screen.queryByTestId("filho-escola-mensalidade-0")).not.toBeInTheDocument();
    cleanup();

    renderStep1({ outros_filhos: [{ ...EMPTY_OTHER_CHILD, estuda: "particular" }] });
    expect(screen.getByTestId("filho-escola-mensalidade-0")).toBeInTheDocument();
  });

  it("asks about work from 14 and about living at home from 18", () => {
    const now = new Date();
    const bornYearsAgo = (years: number) => `${now.getFullYear() - years}-01-01`;

    renderStep1({ outros_filhos: [{ ...EMPTY_OTHER_CHILD, nascimento: bornYearsAgo(10) }] });
    expect(screen.queryByTestId("filho-trabalha-0")).not.toBeInTheDocument();
    expect(screen.queryByTestId("filho-mora-com-familia-0")).not.toBeInTheDocument();
    cleanup();

    renderStep1({ outros_filhos: [{ ...EMPTY_OTHER_CHILD, nascimento: bornYearsAgo(15) }] });
    expect(screen.getByTestId("filho-trabalha-0")).toBeInTheDocument();
    expect(screen.queryByTestId("filho-mora-com-familia-0")).not.toBeInTheDocument();
    cleanup();

    renderStep1({
      outros_filhos: [{ ...EMPTY_OTHER_CHILD, nascimento: bornYearsAgo(20), trabalha: "sim" }],
    });
    expect(screen.getByTestId("filho-renda-mensal-0")).toBeInTheDocument();
    expect(screen.getByTestId("filho-mora-com-familia-0")).toBeInTheDocument();
  });

  it("shows error messages for invalid fields", () => {
    renderStep1({}, { pai_nome: "Campo obrigatório", endereco: "Endereço é obrigatório" });
    expect(screen.getByText("Campo obrigatório")).toBeInTheDocument();
    expect(screen.getByText("Endereço é obrigatório")).toBeInTheDocument();
  });

  it("renders upload areas for parent documents", () => {
    renderStep1();
    expect(screen.getByText("Declaração de vaga do colégio")).toBeInTheDocument();
    expect(screen.getByText(/RG ou CPF do pai/)).toBeInTheDocument();
    expect(screen.getByText(/RG ou CPF da mãe/)).toBeInTheDocument();
    expect(screen.getByText(/comprovante de endereço/)).toBeInTheDocument();
  });

  it("places the school vacancy declaration as the first upload option", () => {
    renderStep1();
    const uploadAreas = screen.getAllByTestId("upload-area");
    expect(uploadAreas[0]).toHaveTextContent(
      "para enviar a declaração de vaga do colégio"
    );
  });

  it("asks for the priest's recommendation letter right after the vacancy declaration", () => {
    renderStep1({}, { carta_recomendacao: "Campo obrigatório" });
    expect(screen.getByText("Carta de recomendação do padre")).toBeInTheDocument();
    const uploadAreas = screen.getAllByTestId("upload-area");
    expect(uploadAreas[1]).toHaveTextContent(
      "para enviar a carta de recomendação do padre"
    );
    expect(screen.getByText("Campo obrigatório")).toBeInTheDocument();
  });

  it("updates mae_cpf on change", () => {
    const { onChange } = renderStep1();
    fireEvent.change(screen.getByTestId("mae-cpf"), {
      target: { value: "123.456.789-00" },
    });
    expect(onChange).toHaveBeenCalledWith({ mae_cpf: "123.456.789-00" });
  });
});
