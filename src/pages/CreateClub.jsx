import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useNotify } from "../context/NotifyContext";
import { createClub } from "../services/clubService";
import {
  prepareClubImage,
  ACCEPTED_IMAGE_TYPES
} from "../utils/imageUtils";
import ClubAvatar from "../components/ClubAvatar";
import "./CreateClub.css";

function CreateClub({ user }) {
  const navigate = useNavigate();
  const notify = useNotify();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Jogos");
  const [visibility, setVisibility] = useState("public");
  const [format, setFormat] = useState("forum");
  const [photoURL, setPhotoURL] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handlePhoto(event) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    try {
      setPhotoURL(await prepareClubImage(file));
    } catch (error) {
      notify.error(error?.message || "Não foi possível processar a imagem.");
    } finally {
      input.value = "";
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    try {
      const createdClub = await createClub(
        { name, description, category, visibility, format, photoURL },
        user
      );

      notify.success("Clube criado com sucesso!");
      navigate(`/clube/${createdClub?.id || createdClub}`);
    } catch (error) {
      console.error(error);
      notify.error(error?.message || "Não foi possível criar o clube.");
    } finally {
      setSubmitting(false);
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

        <label htmlFor="club-photo">Foto do clube (opcional)</label>
        <ClubAvatar name={name} photoURL={photoURL} />
        <input
          id="club-photo"
          type="file"
          accept={ACCEPTED_IMAGE_TYPES}
          onChange={handlePhoto}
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

        <button type="submit" disabled={submitting}>
          {submitting ? "Criando..." : "Criar clube"}
        </button>
      </form>
    </main>
  );
}

export default CreateClub;