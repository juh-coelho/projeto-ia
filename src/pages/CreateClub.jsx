import { useState } from "react";
import { createClub } from "../services/clubService";

function CreateClub({ user }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Jogos");
  const [visibility, setVisibility] = useState("public");
  const [format, setFormat] = useState("forum");

  async function handleSubmit(event) {
    event.preventDefault();

    try {
      await createClub(
        { name, description, category, visibility, format },
        user
      );

      alert("Clube criado com sucesso!");
    } catch (error) {
      console.error(error);
      alert("Não foi possível criar o clube.");
    }
  }

  return (
    <main>
      <h1>Criar clube</h1>

      <form onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Nome do clube"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />

        <textarea
          placeholder="Descrição do clube"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />

        <label>Categoria</label>
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="Leitura">Leitura</option>
          <option value="Séries">Séries</option>
          <option value="Jogos">Jogos</option>
          <option value="Filmes">Filmes</option>
          <option value="Outros">Outros</option>
        </select>

        <label>Privacidade</label>
        <select
          value={visibility}
          onChange={(event) => setVisibility(event.target.value)}
        >
          <option value="public">Público</option>
          <option value="private">Privado</option>
        </select>

        <label>Funcionamento</label>
        <select
          value={format}
          onChange={(event) => setFormat(event.target.value)}
        >
          <option value="forum">Fórum</option>
          <option value="cycles">Por ciclos</option>
        </select>

        <button type="submit">Criar clube</button>
      </form>
    </main>
  );
}

export default CreateClub;