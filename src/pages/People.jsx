import { useState } from "react";
import { Link } from "react-router-dom";
import { searchPublicProfiles } from "../services/postService";

function People({ user }) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);

  async function handleSearch(event) {
    event.preventDefault();
    const clean = term.trim();

    if (clean.length < 2) return;

    setSearching(true);
    try {
      const profiles = await searchPublicProfiles(clean, user?.uid);
      setResults(profiles);
      setSearched(true);
    } catch (error) {
      console.error("Erro ao buscar pessoas:", error);
    } finally {
      setSearching(false);
    }
  }

  return (
    <main className="club-details">
      <div className="editorial-shell">
        <h1>Pessoas</h1>
        <p>Busque outros membros da comunidade pelo nome ou usuário.</p>

        <form onSubmit={handleSearch} style={{ display: "flex", gap: "8px", margin: "16px 0" }}>
          <input
            type="text"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Digite pelo menos 2 letras..."
            minLength={2}
            required
          />
          <button type="submit" disabled={searching || term.trim().length < 2}>
            {searching ? "Buscando..." : "Buscar"}
          </button>
        </form>

        {searched && results.length === 0 && (
          <p className="editorial-state">Nenhuma pessoa encontrada.</p>
        )}

        {results.length > 0 && (
          <ul className="profile-club-list">
            {results.map((person) => (
              <li key={person.id}>
                <Link to={`/usuario/${person.id}`}>
                  {person.name || "Membro"}
                </Link>
                {person.username && (
                  <span className="profile-club-meta">
                    {" "}• @{person.username.replace(/^@/, "")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

export default People;