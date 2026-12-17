import { useState, useEffect, useCallback } from "react";
import { useParams } from "react-router-dom";
import { useNotify } from "../context/NotifyContext";

import {
  getClubJoinRequests,
  approveJoinRequest,
  rejectJoinRequest
} from "../services/clubService";

function ManageRequests() {
  const { clubId } = useParams();
  const notify = useNotify();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState("");

  const loadRequests = useCallback(async () => {
    try {
      const requestsList = await getClubJoinRequests(clubId);
      setRequests(requestsList);
    } catch (error) {
      console.error("Erro ao buscar solicitações:", error);
      notify.error("Não foi possível carregar as solicitações.");
    } finally {
      setLoading(false);
    }
  }, [clubId, notify]);

  async function handleApprove(request) {
    const requestId = request.id;
    setProcessing(requestId);

    try {
      await approveJoinRequest(requestId);
      await loadRequests();
      notify.success(
        `Solicitação de ${request.userName || "usuário"} aprovada!`
      );
    } catch (error) {
      console.error("Erro ao aprovar solicitação:", error);
      notify.error(error?.message || "Não foi possível aprovar.");
    } finally {
      setProcessing("");
    }
  }

  async function handleReject(request) {
    const requestId = request.id;
    setProcessing(requestId);

    try {
      await rejectJoinRequest(requestId);
      await loadRequests();
      notify.success(
        `Solicitação de ${request.userName || "usuário"} rejeitada.`
      );
    } catch (error) {
      console.error("Erro ao rejeitar solicitação:", error);
      notify.error(error?.message || "Não foi possível rejeitar.");
    } finally {
      setProcessing("");
    }
  }

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  if (loading) {
    return <p>Carregando solicitações...</p>;
  }

  return (
    <main>
      <h1>Solicitações de entrada</h1>

      {requests.length === 0 ? (
        <p>Nenhuma solicitação pendente.</p>
      ) : (
        requests.map((request) => (
          <article key={request.id}>
            <p>Usuário: {request.userName || "Usuário"}</p>
            <p>Status: {request.status}</p>

            <button
              type="button"
              onClick={() => handleApprove(request)}
              disabled={processing !== ""}
            >
              {processing === request.id ? "Processando..." : "Aprovar"}
            </button>

            <button
              type="button"
              onClick={() => handleReject(request)}
              disabled={processing !== ""}
            >
              {processing === request.id ? "Processando..." : "Rejeitar"}
            </button>
          </article>
        ))
      )}
    </main>
  );
}

export default ManageRequests;