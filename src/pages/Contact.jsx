import { useEffect, useState } from "react";
import {
  addDoc,
  collection,
  getDocs,
  query,
  where,
  updateDoc,
  doc,
  serverTimestamp
} from "firebase/firestore";
import { db } from "../firebase";
import { formatStamp } from "../services/adminService";
import "./Contact.css";

function Contact({ user }) {
  const [topic, setTopic] = useState("");
  const [messageText, setMessageText] = useState("");
  const [sending, setSending] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    let active = true;

    async function loadMyMessages() {
      if (!user?.uid) return;
      try {
        const q = query(
          collection(db, "contactMessages"),
          where("userId", "==", user.uid)
        );
        const snap = await getDocs(q);
        if (!active) return;

        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...d.data(),
            updatedAt: d.data()?.updatedAt || formatStamp(d.data()?.createdAt)
          }))
          .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));

        setConversations(list);
        if (list.length > 0 && !selectedId) {
          setSelectedId(list[0].id);
        }
      } catch (error) {
        console.error("Erro ao carregar suas mensagens:", error);
      }
    }

    loadMyMessages();
    return () => {
      active = false;
    };
  }, [user?.uid, selectedId]);

  const selectedConv = conversations.find((c) => c.id === selectedId) || null;

  async function handleCreateMessage(e) {
    e.preventDefault();
    if (!user?.uid || !topic.trim() || !messageText.trim()) return;

    setSending(true);
    setFeedback("");
    try {
      const now = formatStamp(new Date());
      const authorName = user.displayName || user.email || "Membro";
      const handle = user.email ? `@${user.email.split("@")[0]}` : "@membro";

      const payload = {
        userId: user.uid,
        userName: authorName,
        handle,
        topic: topic.trim(),
        status: "Pendentes",
        createdAt: serverTimestamp(),
        updatedAt: now,
        thread: [
          {
            sender: "user",
            author: authorName,
            time: now,
            text: messageText.trim()
          }
        ]
      };

      const ref = await addDoc(collection(db, "contactMessages"), payload);
      const created = { id: ref.id, ...payload };

      setConversations((prev) => [created, ...prev]);
      setSelectedId(ref.id);
      setTopic("");
      setMessageText("");
      setFeedback("Mensagem enviada! A equipe do EntreClubes responderá em breve.");
    } catch (error) {
      console.error("Erro ao enviar mensagem:", error);
      setFeedback("Não foi possível enviar a mensagem. Tente novamente.");
    } finally {
      setSending(false);
    }
  }

  async function handleReply(e) {
    e.preventDefault();
    if (!selectedConv || !replyText.trim()) return;

    const now = formatStamp(new Date());
    const authorName = user.displayName || user.email || "Membro";
    const updatedThread = [
      ...(selectedConv.thread || []),
      {
        sender: "user",
        author: authorName,
        time: now,
        text: replyText.trim()
      }
    ];

    try {
      await updateDoc(doc(db, "contactMessages", selectedConv.id), {
        thread: updatedThread,
        status: "Pendentes",
        updatedAt: now
      });

      setConversations((prev) =>
        prev.map((c) =>
          c.id === selectedConv.id
            ? { ...c, thread: updatedThread, status: "Pendentes", updatedAt: now }
            : c
        )
      );
      setReplyText("");
    } catch (error) {
      console.error("Erro ao responder conversa:", error);
    }
  }

  return (
    <div className="ec-contact-page">
      <header className="ec-contact-header">
        <h1>Entre em contato</h1>
        <p>Envie dúvidas, sugestões ou problemas técnicos diretamente para a administração do EntreClubes.</p>
      </header>

      <div className="ec-contact-grid">
        <section className="ec-contact-card">
          <h2>Nova mensagem</h2>
          <form onSubmit={handleCreateMessage}>
            <div className="ec-contact-field">
              <label htmlFor="contact-topic">Assunto</label>
              <input
                id="contact-topic"
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Ex.: Dúvida sobre ciclo ou sugestão de melhoria"
              />
            </div>

            <div className="ec-contact-field">
              <label htmlFor="contact-body">Mensagem</label>
              <textarea
                id="contact-body"
                required
                rows={4}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder="Descreva sua dúvida ou solicitação..."
              />
            </div>

            <button type="submit" className="ec-contact-btn" disabled={sending}>
              {sending ? "Enviando..." : "Enviar mensagem"}
            </button>
            {feedback && <p className="ec-contact-feedback">{feedback}</p>}
          </form>
        </section>

        <section className="ec-contact-card">
          <h2>Minhas conversas ({conversations.length})</h2>

          {conversations.length === 0 ? (
            <p className="ec-contact-empty">Você ainda não abriu nenhuma conversa com a equipe.</p>
          ) : (
            <div className="ec-contact-list">
              {conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`ec-contact-item ${selectedId === c.id ? "is-active" : ""}`}
                  onClick={() => setSelectedId(c.id)}
                >
                  <div>
                    <strong>{c.topic}</strong>
                    <span>{c.updatedAt}</span>
                  </div>
                  <span className={`ec-contact-badge ${c.status === "Respondidas" ? "is-ok" : ""}`}>
                    {c.status}
                  </span>
                </button>
              ))}
            </div>
          )}

          {selectedConv && (
            <div className="ec-contact-thread-wrap">
              <div className="ec-contact-thread">
                {(selectedConv.thread || []).map((msg, idx) => (
                  <div
                    key={idx}
                    className={`ec-contact-bubble ${msg.sender === "admin" ? "is-admin" : "is-user"}`}
                  >
                    <div className="ec-contact-meta">
                      {msg.author} · {msg.time}
                    </div>
                    <div>{msg.text}</div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleReply} className="ec-contact-reply-form">
                <textarea
                  rows={2}
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Responder nesta conversa..."
                />
                <button type="submit" className="ec-contact-btn">
                  Enviar resposta
                </button>
              </form>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default Contact;