# EntreClubes

Plataforma web social desenvolvida para conectar pessoas com interesses em comum por meio de clubes temáticos de livros, séries, filmes, jogos e música. A plataforma oferece organização por ciclos ou fórum geral, publicações, comentários, enquetes, controle de spoilers, notificações e ferramentas de moderação.

Projeto acadêmico desenvolvido no âmbito da disciplina de Aplicações de IA Generativa / Desenvolvimento de Software na Universidade Federal de São Carlos (UFSCar), Campus Sorocaba.

## Funcionalidades principais

- Exploração e criação de clubes temáticos públicos e privados.
- Organização dos clubes por ciclos de leitura/acompanhamento ou fórum geral.
- Criação, visualização, curtida, compartilhamento e exclusão de publicações.
- Suporte a spoilers e enquetes nas publicações.
- Comentários e respostas encadeadas.
- Perfis de usuários e personalização de imagens com recorte (`ImageCropper`).
- Feedback visual por meio de notificações (`NotifyContext` / `simple notify`).
- Administração de clubes e gerenciamento de membros.
- Gerenciamento de solicitações de entrada e ferramentas de moderação.

## Tecnologias utilizadas

- **React:** desenvolvimento da interface e arquitetura baseada em componentes.
- **Vite:** ambiente de desenvolvimento e empacotamento para produção.
- **JavaScript (ES6+), HTML5 e CSS3:** lógica da aplicação, serviços e estilização, incluindo suporte aos temas claro e escuro.
- **Firebase (Authentication, Cloud Firestore e Hosting):** autenticação de usuários, banco de dados NoSQL com regras de segurança (`firestore.rules`) e hospedagem.
- **Node.js:** execução de scripts e ferramentas de build no ambiente local.

## Como executar o projeto

1. Instale as dependências:

```bash
npm install
```

> **Observação:** Caso ocorra algum erro de importação relacionado ao recorte de imagens (`react-easy-crop`), instale o pacote manualmente:

```bash
npm install react-easy-crop
```

2. Configure as variáveis de ambiente do Firebase, conforme a configuração do projeto.

3. Inicie o servidor de desenvolvimento:

```bash
npm run dev
```

## Observações de desenvolvimento

- O desenvolvimento contou com o apoio de ferramentas de inteligência artificial generativa, como Gemini e ChatGPT, para auxiliar na estruturação, implementação, depuração e documentação do projeto. As decisões técnicas e a validação das funcionalidades foram realizadas durante o desenvolvimento da aplicação.
