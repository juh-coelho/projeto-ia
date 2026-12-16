
import { useState, useEffect } from "react";
import { getClubs } from "../services/clubService";
import { Link } from "react-router-dom";
import ClubAvatar from "../components/ClubAvatar";
import "./ExploreClubs.css";

function formatDate(timestamp) {
  if (!timestamp?.toDate) return "Data não disponível";

  return timestamp.toDate().toLocaleDateString("pt-BR");
}

function ExploreClubs({ user }) {
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadClubs() {
      setLoading(true);

      try {
        const clubsList = await getClubs(user?.uid);

        if (active) {
          setClubs(
            clubsList.filter((club) => club.status !== "archived")
          );
        }
      } catch (error) {
        console.error("Erro ao buscar clubes:", error);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadClubs();

    return () => {
      active = false;
    };
  }, [user]);

  if (loading) {
    return (
      <main className="explore-page">
        <p>Carregando clubes...</p>
      </main>
    );
  }

  return (
    <main className="explore-page">
      <header className="explore-header">
        <div>
          <span className="explore-eyebrow">ENCONTRE SUA COMUNIDADE</span>
          <h1>Explorar clubes</h1>
          <p>
            Descubra espaços para compartilhar interesses e conversar
            com outras pessoas.
          </p>
        </div>

        {user && (
          <Link to="/criar-clube" className="create-club-link">
            + Criar clube
          </Link>
        )}
      </header>

      {clubs.length === 0 ? (
        <section className="empty-clubs">
          <h2>Nenhum clube encontrado</h2>
          <p>Que tal criar o primeiro?</p>
          {user && (
            <Link to="/criar-clube" className="create-club-link">
              Criar clube
            </Link>
          )}
        </section>
      ) : (
        <section className="clubs-grid">
          {clubs.map((club) => (
            <article className="club-card" key={club.id}>
              <div className="club-card-top">
                <span className="club-category">{club.category}</span>

                <span
                  className={`club-visibility ${
                    club.visibility === "public" ? "is-public" : "is-private"
                  }`}
                >
                  {club.visibility === "public" ? "Público" : "Privado"}
                </span>
              </div>

              <ClubAvatar name={club.name} photoURL={club.photoURL} />

              <h2>{club.name}</h2>

              <p className="club-description">
                {club.description || "Este clube ainda não possui descrição."}
              </p>

              <div className="club-card-details">
                <p>
                  <span>Funcionamento</span>
                  {club.format === "forum" ? "Fórum" : "Por ciclos"}
                </p>

                <p>
                  <span>Criado por</span>
                  {club.creatorName || "Criador"}
                </p>

                <p>
                  <span>Criado em</span>
                  {formatDate(club.createdAt)}
                </p>

                <p>
                  <span>Participantes</span>
                  {club.memberCount === null
                    ? "Visível para membros"
                    : `${club.memberCount} ${
                        club.memberCount === 1 ? "membro" : "membros"
                      }`}
                </p>
              </div>

              {club.isMember && (
                <p className="club-member-status">
                  ✓ Você participa deste clube
                  {club.myRole === "admin" ? " como administrador" : ""}
                </p>
              )}

              <Link
                to={`/clube/${club.id}`}
                className="club-card-link"
              >
                Ver clube →
              </Link>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}

export default ExploreClubs;
