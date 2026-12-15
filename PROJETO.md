# PROJETO — Plataforma de Clubes

## 1. Visão geral

### 1.1 Objetivo

O projeto consiste no desenvolvimento de uma plataforma web voltada à criação e participação em comunidades organizadas em torno de interesses em comum, como livros, filmes, séries, jogos, música, tecnologia e outros assuntos.

A plataforma permite que os usuários criem clubes públicos ou privados, participem de discussões, compartilhem publicações, realizem votações e organizem atividades coletivas por meio de ciclos.

### 1.2 Problema e proposta

A proposta é oferecer um espaço para que pessoas com interesses semelhantes possam se reunir e interagir. Diferentemente de uma rede social tradicional, a organização da plataforma é centrada nos clubes e nas comunidades.

Além das discussões permanentes, os clubes podem organizar atividades com períodos definidos, como leituras mensais, sessões de filmes, jogos coletivos e desafios.

Essas atividades são opcionais, permitindo que cada clube funcione de acordo com os interesses de seus participantes.

### 1.3 Público-alvo

Pessoas interessadas em compartilhar experiências, opiniões e atividades relacionadas a temas específicos, seja por meio de discussões livres ou atividades coletivas organizadas.

---

## 2. Funcionamento da plataforma

### 2.1 Usuários

A plataforma possui três níveis principais de participação:

- **Visitantes:** podem visualizar clubes públicos e suas publicações, mas precisam criar uma conta para participar.
- **Usuários cadastrados:** podem criar clubes, participar de comunidades, publicar, comentar, votar e seguir outros usuários.
- **ADMS da plataforma:** responsáveis pela administração geral, moderação e manutenção das regras da plataforma.

Dentro de cada clube também existem diferentes permissões:

- **Criador:** usuário responsável pela criação original do clube.
- **Administrador:** usuário com permissões de gerenciamento do clube.
- **Membro:** participante comum do clube.

Um criador também possui permissões administrativas, mas sua posição histórica é preservada.

### 2.2 Criação de clubes

Qualquer usuário cadastrado pode criar um clube.

Durante a criação, são definidas as seguintes informações:

- Nome;
- Descrição;
- Categoria;
- Imagem de identificação;
- Visibilidade (público ou privado);
- Regras do clube.

Categorias iniciais:

- Leitura;
- Séries;
- Jogos;
- Filmes;
- Outros.

A categoria "Outros" permite a criação de clubes com temas híbridos ou que não se encaixem nas opções anteriores.

Todos os clubes possuem a mesma estrutura básica, independentemente da categoria ou de organizarem ciclos.

### 2.3 Estrutura dos clubes

Todo clube possui:

- Discussão geral;
- Membros e administradores;
- Publicações e comentários;
- Votações;
- Informações e regras;
- Possibilidade de organizar ciclos.

A discussão geral é permanente e permite conversas sobre o tema do clube sem depender de atividades programadas.

Os ciclos são opcionais. Um clube pode existir exclusivamente como espaço de discussão ou também organizar atividades coletivas.

Exemplo: um clube sobre livros pode manter discussões gerais sobre literatura e, simultaneamente, organizar ciclos mensais de leitura.

### 2.4 Visibilidade e entrada

Os clubes podem ser públicos ou privados.

**Clubes públicos:**
- Qualquer pessoa pode visualizar o clube e suas publicações.
- Usuários cadastrados podem entrar automaticamente.
- Somente membros podem publicar e comentar.

**Clubes privados:**
- O conteúdo é restrito aos membros.
- A entrada pode ocorrer por convite de um administrador ou por solicitação de participação.
- Solicitações precisam ser aprovadas por um administrador.
- Convites permanecem pendentes até serem aceitos ou recusados.

---

## 3. Administração dos clubes

### 3.1 Permissões

Um clube pode possuir vários administradores.

O criador torna-se automaticamente o primeiro membro e administrador.

Administradores podem:
- Promover membros a administradores;
- Remover outros administradores;
- Moderar publicações e comentários;
- Fixar publicações;
- Criar e gerenciar ciclos;
- Aprovar ou rejeitar solicitações de entrada;
- Arquivar o clube.

O criador original possui proteção especial:
- Não pode ser removido por outro administrador;
- Não pode ser rebaixado por outro administrador;
- Pode deixar o clube voluntariamente.

### 3.2 Sucessão administrativa

Caso o criador deixe o clube:

1. Se existirem outros administradores ativos, eles continuam administrando normalmente.
2. Se não existirem outros administradores, o sistema promove automaticamente o membro ativo com a data de entrada mais antiga.
3. Se não houver membros restantes, o clube poderá ser arquivado.

A autoria original do clube deve ser preservada, mesmo quando o criador deixa de participar ou exclui sua conta.

### 3.3 Arquivamento e exclusão

Administradores do clube podem arquivar o clube.

Quando arquivado:
- Deixa de aparecer nas buscas e recomendações;
- Novas publicações, comentários e participações são bloqueados;
- O histórico permanece preservado para consulta;
- Pode ser solicitada sua reativação.

O criador ou um administrador pode solicitar a reativação. Quando não houver administradores disponíveis, a solicitação poderá ser encaminhada aos ADMS da plataforma.

Os ADMS analisam o histórico do clube, os antigos administradores e o motivo do arquivamento antes de decidir sobre a reativação.

A exclusão definitiva de um clube é permitida somente ao criador original ou aos ADMS da plataforma.

---

## 4. Publicações e comentários

Todos os membros podem criar publicações e comentar.

Regras:
- O autor pode editar ou excluir suas próprias publicações e comentários.
- Administradores podem excluir conteúdos que violem as regras do clube, sejam ofensivos ou estejam fora do tema.
- ADMS da plataforma também podem realizar ações de moderação.
- Administradores podem fixar publicações para deixá-las em destaque.

As publicações permanecem no clube mesmo quando seu autor deixa de participar, a menos que sejam excluídas pelo próprio autor ou por alguém com permissão de moderação.

---

## 5. Ciclos e atividades coletivas

### 5.1 Funcionamento

Os ciclos são atividades opcionais organizadas pelos administradores dos clubes.

Exemplos:
- Leitura coletiva de um livro;
- Assistir e discutir um filme;
- Jogar determinado jogo durante um período;
- Realizar um desafio de escrita.

Os administradores definem:
- Nome da atividade;
- Descrição;
- Data de início;
- Data de término.

Os membros podem apresentar sugestões por meio de votações. Os administradores analisam os resultados e decidem quais atividades serão utilizadas.

### 5.2 Regras dos ciclos

- Somente administradores do clube podem criar ciclos.
- Um clube pode ter ciclos futuros programados.
- Um clube não pode possuir ciclos com períodos sobrepostos.
- O sistema deve verificar as datas antes de permitir a criação ou alteração de um ciclo.
- As datas podem ser alteradas pelos administradores.
- Alterações nas datas geram automaticamente uma publicação informativa no clube.
- O resultado de uma votação não inicia um ciclo automaticamente. O administrador ainda precisa configurar e confirmar a atividade.

### 5.3 Apresentação dos ciclos

A discussão geral permanece como a área principal do clube quando não existe um ciclo ativo.

Quando há um ciclo futuro programado, um cartão informativo apresenta sua identificação e data de início.

Quando o ciclo começa, passa a existir uma área própria para acompanhar a atividade.

A discussão geral continua acessível normalmente.

Ciclos concluídos são preservados no histórico do clube.

---

## 6. Votações

Qualquer membro pode criar votações em suas publicações.

As votações também podem ser utilizadas pelos administradores para decisões relacionadas à organização do clube, como a escolha da próxima atividade.

Regras:
- Todos os membros, inclusive administradores, podem votar.
- O criador da votação escolhe se cada participante poderá selecionar uma única opção ou várias opções.
- Os participantes podem alterar seus votos enquanto a votação estiver aberta.
- O criador pode encerrar sua própria votação.
- Administradores podem encerrar qualquer votação do clube.
- Votações administrativas podem ser fixadas no início da aba de discussão geral.

O resultado de uma votação administrativa serve como referência para a decisão dos administradores, mas não cria um ciclo automaticamente.

---

## 7. Sistema de seguidores

A plataforma permite que usuários sigam outros usuários.

Funcionalidades:
- Seguir e deixar de seguir pessoas;
- Visualizar seguidores;
- Visualizar pessoas seguidas;
- Consultar perfis de outros usuários;
- Visualizar informações e atividades públicas dos perfis.

O acompanhamento de outro usuário é automático, sem necessidade de aprovação.

A proposta inicial não inclui um feed geral de publicações de pessoas seguidas. A navegação permanece centrada nos clubes.

---

## 8. Administração geral da plataforma

Os ADMS são responsáveis pelo gerenciamento geral da plataforma.

Suas atribuições incluem:

### 8.1 Moderação de usuários
- Analisar denúncias;
- Advertir usuários;
- Suspender ou banir contas que violem as regras;
- Analisar recursos de usuários penalizados.

### 8.2 Administração de clubes
- Arquivar clubes em situações excepcionais;
- Excluir clubes definitivamente;
- Analisar solicitações de reativação;
- Resolver situações envolvendo clubes sem administradores.

### 8.3 Moderação de conteúdo
- Analisar denúncias de publicações e comentários;
- Remover conteúdos que violem as regras gerais;
- Registrar os motivos das ações de moderação.

### 8.4 Configurações da plataforma
- Gerenciar categorias;
- Administrar os próprios ADMS;
- Gerenciar regras gerais da plataforma.

### 8.5 Histórico administrativo

As ações importantes dos ADMS devem ser registradas para permitir consultas posteriores, incluindo seus motivos e responsáveis.

---

## 9. Navegação da plataforma

A estrutura inicial de navegação proposta é:

### Área do usuário
- **Início:** apresenta os clubes dos quais o usuário participa e sugestões de novos clubes.
- **Explorar clubes:** permite pesquisar e descobrir comunidades por categoria.
- **Pessoas:** permite encontrar usuários e visualizar perfis.
- **Notificações:** reúne avisos e atividades relevantes.
- **Meu perfil:** apresenta informações e atividades do usuário.
- **Criar clube:** permite criar uma nova comunidade.

### Área interna dos clubes

Todos os clubes possuem uma estrutura comum:

- Discussão geral;
- Ciclo atual, quando existir;
- Histórico de ciclos, quando existir;
- Membros;
- Sobre.

### Área administrativa

Acesso restrito aos ADMS da plataforma:

- Denúncias;
- Gerenciamento de usuários;
- Gerenciamento de clubes;
- Solicitações de reativação;
- Gerenciamento de ADMS;
- Histórico de ações administrativas.

---

## 10. Tecnologias utilizadas

### Front-end
- React;
- Vite;
- JavaScript;
- HTML e CSS.

### Back-end e serviços
- Firebase Authentication: autenticação e gerenciamento de contas;
- Cloud Firestore: armazenamento de dados.

### Ferramentas de desenvolvimento
- Visual Studio Code;
- Node.js e npm;
- Git e GitHub.

O Firebase é utilizado como serviço de back-end, dispensando a necessidade de implementar inicialmente um servidor próprio.

---

## 11. Estrutura inicial do banco de dados

O banco de dados será desenvolvido utilizando o Cloud Firestore.

Coleções inicialmente previstas:

| Coleção | Responsabilidade |
|---|---|
| users | Informações dos usuários. |
| clubs | Informações e configurações dos clubes. |
| memberships | Relação entre usuários e clubes, incluindo cargos e status. |
| posts | Publicações dos clubes. |
| comments | Comentários das publicações. |
| cycles | Ciclos e atividades programadas. |
| votes | Votações, opções e informações dos votos. |
| follows | Relações entre seguidores e pessoas seguidas. |
| notifications | Notificações dos usuários. |

Também poderão ser necessárias estruturas complementares para denúncias, histórico administrativo, convites e solicitações.

Os campos, relacionamentos e regras de acesso serão definidos na etapa de modelagem do banco de dados.

---

## 12. Escopo do desenvolvimento

O desenvolvimento será realizado de forma incremental, priorizando um MVP funcional.

### Funcionalidades prioritárias
- Cadastro, login e logout;
- Criação e edição de perfis;
- Criação de clubes;
- Clubes públicos e privados;
- Entrada e saída de clubes;
- Gerenciamento de membros e administradores;
- Publicações e comentários;
- Votações;
- Criação e gerenciamento de ciclos;
- Exploração e pesquisa de clubes.

### Funcionalidades secundárias
- Sistema de seguidores;
- Notificações;
- Painel completo dos ADMS;
- Denúncias e recursos;
- Histórico administrativo detalhado;
- Reativação de clubes arquivados.

A implementação será ajustada conforme o prazo e a complexidade de cada funcionalidade.

---

## 13. Organização do desenvolvimento

O projeto será desenvolvido em etapas:

1. Definição do problema, objetivos e requisitos.
2. Planejamento da arquitetura e modelagem dos dados.
3. Implementação da autenticação e dos perfis.
4. Implementação da criação e gerenciamento de clubes.
5. Implementação de publicações e comentários.
6. Implementação de ciclos e votações.
7. Implementação das funcionalidades complementares.
8. Integração, testes e correções.
9. Documentação e avaliação final.

Cada funcionalidade deverá ser testada antes de ser considerada concluída.

---

## 14. Uso de inteligência artificial

A inteligência artificial será utilizada como ferramenta de apoio durante o desenvolvimento.

Entre as atividades previstas estão:
- Auxílio na elaboração dos requisitos;
- Planejamento da arquitetura;
- Sugestões de organização do código;
- Apoio na implementação;
- Explicação de tecnologias e conceitos;
- Identificação e correção de erros;
- Apoio na elaboração da documentação.

As sugestões produzidas pela IA serão analisadas e avaliadas pelos integrantes do grupo. As decisões finais sobre o projeto e seu código serão tomadas pelos desenvolvedores.

As interações relevantes, os resultados obtidos e as correções realizadas serão documentados para a avaliação do processo de desenvolvimento.

---

## 15. Decisões pendentes

Alguns detalhes ainda precisam ser definidos durante o planejamento e a implementação:

- Visibilidade e privacidade dos perfis;
- Tipos e condições das notificações;
- Detalhamento das permissões de edição e exclusão de informações;
- Funcionamento completo das denúncias e dos recursos;
- Campos definitivos das coleções do Firestore;
- Regras de segurança e validação de dados;
- Critérios e casos de teste de cada funcionalidade.

Essas decisões serão registradas conforme o projeto evoluir.

---

## 16. Observações de desenvolvimento

Este documento representa a referência central para o planejamento e desenvolvimento da plataforma.

Sempre que uma decisão importante for alterada, este arquivo deverá ser atualizado para manter a documentação alinhada à implementação.

A prioridade é desenvolver um sistema integrado, funcional e testado, respeitando o escopo e o prazo estabelecidos.