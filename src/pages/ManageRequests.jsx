import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";

import {
  getClubJoinRequests,
  approveJoinRequest,
  rejectJoinRequest
} from "../services/clubService";

function ManageRequests() {
  const { clubId } = useParams();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState("");
  const [message, setMessage] = useState("");

  async function loadRequests() {
    try {
      const requestsList = await getClubJoinRequests(clubId);
      setRequests(requestsList);
    } catch (error) {
      console.error("Erro ao buscar solicitações:", error);
      setMessage("Não foi possível carregar as solicitações.");
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove(requestId) {
    setProcessing(requestId);
    setMessage("");

    try {
      await approveJoinRequest(requestId);
      await loadRequests();
    } catch (error) {
      console.error("Erro ao aprovar solicitação:", error);
      setMessage(error.message || "Não foi possível aprovar.");
    } finally {
      setProcessing("");
    }
  }

  async function handleReject(requestId) {
    setProcessing(requestId);
    setMessage("");

    try {
      await rejectJoinRequest(requestId);
      await loadRequests();
    } catch (error) {
      console.error("Erro ao rejeitar solicitação:", error);
      setMessage(error.message || "Não foi possível rejeitar.");
    } finally {
      setProcessing("");
    }
  }

  useEffect(() => {
    loadRequests();
  }, [clubId]);

  if (loading) {
    return <p>Carregando solicitações...</p>;
  }

  return (
    <main>
      <h1>Solicitações de entrada</h1>

      {message && <p>{message}</p>}

      {requests.length === 0 ? (
        <p>Nenhuma solicitação pendente.</p>
      ) : (
        requests.map((request) => (
          <article key={request.id}>
            <p>Usuário: {request.userName || "Usuário"}</p>
            <p>Status: {request.status}</p>

            <button
              onClick={() => handleApprove(request.id)}
              disabled={processing !== ""}
            >
              {processing === request.id ? "Processando..." : "Aprovar"}
            </button>

            <button
              onClick={() => handleReject(request.id)}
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