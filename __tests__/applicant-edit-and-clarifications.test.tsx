import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

const { mockRefresh } = vi.hoisted(() => ({ mockRefresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: mockRefresh }),
}));

import { ScholarshipForm } from "@/app/form/_components/scholarship-form";
import { INITIAL_FORM_DATA } from "@/app/form/_components/form-types";
import { ClarificationAnswers } from "@/app/solicitar-bolsa/_components/clarification-answers";
import { MyApplication, type MyApplicationData } from "@/app/solicitar-bolsa/_components/my-application";
import { withServerActions } from "./helpers/server-actions";

const mockAnswer = vi.fn();
const render = withServerActions({ answerClarificationRequest: mockAnswer });

const application: MyApplicationData = {
  status: "pendente",
  data_envio: "2026-11-16T12:00:00Z",
  ano_letivo: "2027",
  alunos: [{ nome: "Levi", serie: "3º Ano" }],
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("MyApplication", () => {
  it("offers editing while the application is under review", () => {
    render(<MyApplication application={application} />);
    expect(screen.getByTestId("edit-application")).toHaveAttribute("href", "/solicitar-bolsa/minha-solicitacao/editar");
  });

  it("hides editing once the application is decided", () => {
    render(<MyApplication application={{ ...application, status: "aprovada" }} />);
    expect(screen.queryByTestId("edit-application")).toBeNull();
  });

  it("flags an unanswered clarification ahead of document requests", () => {
    render(<MyApplication application={application} pendingDocuments={1} pendingClarifications={1} />);
    expect(screen.getByTestId("my-application-status")).toHaveTextContent("Esclarecimento pendente");
  });
});

describe("ClarificationAnswers", () => {
  const question = {
    id: "cl-1",
    pergunta: "O aluguel declarado não bate com o extrato.",
    resposta: null,
    status: "aberta" as const,
    answered_at: null,
  };

  it("sends the answer and shows it as answered", async () => {
    mockAnswer.mockResolvedValue({ success: true, answeredAt: "2026-11-30T15:00:00Z" });
    render(<ClarificationAnswers initialQuestions={[question]} editable />);

    fireEvent.change(screen.getByLabelText("Sua resposta"), { target: { value: "O aluguel subiu em outubro." } });
    fireEvent.click(screen.getByTestId("send-clarification-cl-1"));

    await waitFor(() => expect(screen.getByText(/Sua resposta:/)).toBeInTheDocument());
    expect(mockAnswer).toHaveBeenCalledWith("cl-1", "O aluguel subiu em outubro.");
    expect(mockRefresh).toHaveBeenCalled();
  });

  it("asks for an answer before sending", () => {
    render(<ClarificationAnswers initialQuestions={[question]} editable />);
    fireEvent.click(screen.getByTestId("send-clarification-cl-1"));
    expect(screen.getByRole("alert")).toHaveTextContent("Escreva sua resposta");
    expect(mockAnswer).not.toHaveBeenCalled();
  });

  it("links to the edit form only while the application can change", () => {
    const { unmount } = render(<ClarificationAnswers initialQuestions={[question]} editable />);
    expect(screen.getByRole("link", { name: "Corrigir dados da solicitação" })).toBeInTheDocument();
    unmount();
    render(<ClarificationAnswers initialQuestions={[question]} editable={false} />);
    expect(screen.queryByRole("link", { name: "Corrigir dados da solicitação" })).toBeNull();
  });
});

describe("ScholarshipForm in edit mode", () => {
  it("labels the last step as saving changes", () => {
    render(<ScholarshipForm mode="edit" initialData={INITIAL_FORM_DATA} initialStep={6} />);
    expect(screen.getByTestId("btn-submit")).toHaveTextContent("Salvar alterações");
  });
});
