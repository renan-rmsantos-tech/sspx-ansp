import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/solicitacoes",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { ApplicationCard } from "@/app/admin/_components/application-card";
import { applicationDetails, applications } from "@/app/admin/solicitacoes/solicitacoes.fixtures";
import { ServerActionsProvider } from "@/components/server-actions";
import { fixtureActions } from "@/proto/server-actions.fixtures";

const pending = applications.find((app) => app.id === "app-oliveira")!;
const approved = applications.find((app) => app.status === "aprovada")!;

function renderCard(app = pending, overrides: Parameters<typeof fixtureActions>[0] = {}) {
  const onUpdated = vi.fn();
  const getApplicationDetail = vi.fn(async (id: string) => ({ data: applicationDetails[id], error: null }));
  const updateApplicationData = vi.fn(async () => ({ success: true as const }));
  render(
    <ServerActionsProvider
      actions={fixtureActions({
        getApplicationDetail: getApplicationDetail as never,
        getApplicationObservations: async () => [],
        getCurrentIssuedDocuments: async () => [],
        getIssuedDocumentHistory: async () => [],
        updateApplicationData,
        ...overrides,
      })}
    >
      <ApplicationCard application={app} onDecision={vi.fn()} onUpdated={onUpdated} defaultOpen />
    </ServerActionsProvider>
  );
  return { onUpdated, getApplicationDetail, updateApplicationData };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Editar dados (Administração)", () => {
  it("corrects an expense and refreshes the record", async () => {
    const { updateApplicationData, onUpdated, getApplicationDetail } = renderCard();

    fireEvent.click(await screen.findByTestId("edit-data-button"));
    const rent = screen.getByTestId("edit-despesa_aluguel") as HTMLInputElement;
    expect(rent.value).not.toBe("");
    fireEvent.change(rent, { target: { value: "1.400,00" } });
    fireEvent.click(screen.getByTestId("application-data-save"));

    await waitFor(() => expect(screen.getByTestId("application-data-saved")).toBeInTheDocument());
    const [id, payload] = updateApplicationData.mock.calls[0] as unknown as [string, Record<string, any>];
    expect(id).toBe("app-oliveira");
    expect(payload.despesas.aluguel).toBe(1400);
    expect(payload.alunos.map((aluno: { id: string }) => aluno.id)).toEqual(
      applicationDetails["app-oliveira"].students.map((student) => student.id)
    );
    expect(getApplicationDetail).toHaveBeenCalledTimes(2);
    expect(onUpdated).toHaveBeenCalledWith("app-oliveira", expect.objectContaining({ pai_nome: expect.any(String) }));
    expect(screen.queryByTestId("application-data-form")).toBeNull();
  });

  it("corrects the family's financial notes", async () => {
    const { updateApplicationData } = renderCard();

    fireEvent.click(await screen.findByTestId("edit-data-button"));
    const notes = screen.getByTestId("edit-observacoes_financeiras") as HTMLTextAreaElement;
    expect(notes.value).toBe(applicationDetails["app-oliveira"].observacoes_financeiras);
    fireEvent.change(notes, { target: { value: "Renda revisada com a família." } });
    fireEvent.click(screen.getByTestId("application-data-save"));

    await waitFor(() => expect(updateApplicationData).toHaveBeenCalledTimes(1));
    const [, payload] = updateApplicationData.mock.calls[0] as unknown as [string, Record<string, any>];
    expect(payload.observacoes_financeiras).toBe("Renda revisada com a família.");
  });

  it("does not offer document fields", async () => {
    renderCard();
    fireEvent.click(await screen.findByTestId("edit-data-button"));
    expect(screen.queryByText(/Clique ou arraste/i)).toBeNull();
    expect(document.querySelector("input[type=file]")).toBeNull();
  });

  it("lists the server's validation issues and keeps the form open", async () => {
    renderCard(pending, {
      updateApplicationData: async () => ({
        success: false as const,
        error: "Revise os campos indicados.",
        issues: ["CPF do pai: CPF inválido"],
      }),
    });

    fireEvent.click(await screen.findByTestId("edit-data-button"));
    fireEvent.click(screen.getByTestId("application-data-save"));

    expect(await screen.findByTestId("application-data-error")).toHaveTextContent("CPF do pai: CPF inválido");
    expect(screen.getByTestId("application-data-form")).toBeInTheDocument();
  });

  it("is not available once the application is decided", async () => {
    renderCard(approved);
    await screen.findByTestId("application-detail");
    expect(screen.queryByTestId("edit-data-button")).toBeNull();
  });
});
