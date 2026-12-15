
const basicCategories = [
  "Discussão",
  "Opinião",
  "Sugestão",
  "Reclamação",
  "Pergunta",
  "Outros"
];

const postCategories = {
  Leitura: {
    categories: [
      "Discussão",
      "Opinião",
      "Sugestão",
      "Reclamação",
      "Pergunta",
      "Análise de obra",
      "Personagens",
      "Teorias",
      "Indicação de leitura",
      "Trechos marcantes",
      "Outros"
    ],
    suggestedTags: [
      "spoiler", "resenha", "recomendação", "clássicos",
      "fantasia", "romance", "ficção"
    ]
  },

  Jogos: {
    categories: [
      "Discussão",
      "Opinião",
      "Sugestão",
      "Reclamação",
      "Pergunta",
      "Dicas e estratégias",
      "Ajuda no jogo",
      "Análise de jogo",
      "Conquistas",
      "Recomendações",
      "Outros"
    ],
    suggestedTags: [
      "spoiler", "dicas", "multiplayer", "indicação",
      "gameplay", "conquistas", "ajuda"
    ]
  },

  Filmes: {
    categories: [
      "Discussão",
      "Opinião",
      "Sugestão",
      "Reclamação",
      "Pergunta",
      "Crítica",
      "Teorias",
      "Análise de personagens",
      "Recomendações",
      "Discussão sobre o final",
      "Outros"
    ],
    suggestedTags: [
      "spoiler", "crítica", "recomendação",
      "terror", "comédia", "ficção"
    ]
  },

  Séries: {
    categories: [
      "Discussão",
      "Opinião",
      "Sugestão",
      "Reclamação",
      "Pergunta",
      "Teorias",
      "Personagens",
      "Episódios",
      "Recomendações",
      "Discussão sobre temporadas",
      "Outros"
    ],
    suggestedTags: [
      "spoiler", "teoria", "temporada",
      "episódio", "recomendação", "final"
    ]
  },

  Outros: {
    categories: basicCategories,
    suggestedTags: [
      "dúvida", "recomendação", "ideia", "conversa"
    ]
  }
};

export function getPostOptions(clubCategory) {
  const categoryKey = Object.keys(postCategories).find(
    (key) => key.toLowerCase() === (clubCategory || "").trim().toLowerCase()
  );

  return postCategories[categoryKey] || postCategories.Outros;
}

export default postCategories;
