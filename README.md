# Dragging for Survival

Jogo web interativo desenvolvido em React e Vite para a unidade curricular de **Programação e Desenvolvimento Web (LEDJD, 2.º ano, 2026/27)**. O jogador controla um mapa em forma de curral com as mãos e roda um laser defensivo central com a cabeça para sobreviver às vagas de criaturas carregadas a partir da PokéAPI.

## Grupo e links

* **Nome:** Tiago Silva Marinho — **N.º:** 32226
* **Nome:**  Vasco Castro Gouveia — **N.º:** 32217
* **Jogo publicado (HTTPS):**
* **Navegação com transição animada:** rotas dedicadas para **Menu Principal** (`/`), **Como Jogar** (`/como-jogar`), **Definições** (`/definicoes`), **Jogo** (`/jogo`) e **Ranking** (`/ranking`).
* **Definições persistidas no contexto da aplicação:** nome do jogador, modo de controlo e ativação/desativação de som.

## Como jogar

### Com câmara (MediaPipe Tasks Vision)
Ao entrar na partida, o jogo pede acesso à câmara e apresenta os estados de preparação (`a pedir permissão`, `permissão negada`, `à procura do jogador` e `pronto a jogar`), desligando a câmara automaticamente ao sair do ecrã de jogo.

* **Mãos (`HandLandmarker`):** fechar a mão ou fazer pinça agarra e puxa o mapa no ecrã, deslocando os inimigos em relação ao núcleo central e aplicando um efeito de mola visual no núcleo. O cursor no `canvas` mostra em permanência o estado atual (mão aberta para agarrar ou a puxar o mapa).
* **Cabeça (`FaceLandmarker`):** virar a cabeça para a esquerda ou para a direita roda o laser central (acompanhado pela cabeça virtual no centro com olhos e boca) para atingir os inimigos dentro do alcance. A deteção mantém-se brevemente se o rosto falhar por instantes antes de regressar ao centro.

### Sem câmara (modo alternativo)
* **Controlos alternativos:** .

## API externa, dados e reserva local

* **API utilizada:** PokéAPI (`https://pokeapi.co/`), consultada através do serviço `pokeApiService.js` para carregar as criaturas de cada vaga.
* **Relação entre os dados e o jogo:** os dados devolvidos pela PokéAPI definem as criaturas que aparecem em cada onda e respetivas estatísticas (`speed` para a velocidade de deslocação em direção ao núcleo e `hp` para a resistência/acertos necessários para eliminar cada inimigo).
* **Dados locais de reserva (fallback):** quando a API externa falha ou está lenta, o jogo recorre a dados locais de reserva para continuar a funcionar e apresenta um aviso ao jogador a indicar que estão a ser usados dados guardados.

## Geração procedimental e aleatoriedade

* **Como funciona:** a composição e o ritmo das vagas são gerados por código a partir dos dados obtidos na API e de aleatoriedade, com os inimigos a surgirem a partir de ângulos variados à volta do núcleo (`SPAWN_DISTANCE` / `DISTANCIA_SPAWN`) e progressão entre ondas.

## Bibliotecas e arquitetura

* **Bibliotecas principais:** React, Vite, React Router (`BrowserRouter`) e `@mediapipe/tasks-vision` (`HandLandmarker` e `FaceLandmarker`).
* **Efeitos visuais e som:** implementados no `canvas` (curral com relva translúcida, grelha e cerca, cabeça central(núcleo) reativa ao laser e a dano, flashes ao acertar e partículas de explosão), em CSS (`App.css` / `index.css`) e através do módulo de som do projeto (`soundService.js` — `unlockSound`, `playHit`, `playDefeat`, `playCoreDamage`).
* **Organização do código:** o projeto está dividido em `components` (`MenuScreen`, `GameScreen`, `GameHud`, `CameraOverlay`), `services` (`pokeApiService`, `soundService` e serviços adicionais), `constants` (`visionAndWaves`) e gestão de estado/rotas com `useState`, `useEffect` com limpeza e `Context`.
* **Ranking:** o projeto dispõe de uma rota/ecrã próprio de ranking (`RankingScreen.jsx`) que guarda e lê as melhores pontuações no `localStorage` (até ao Top 20, ordenadas da mais alta para a mais baixa), registando **nome do jogador**, **pontuação** e **data** através de `rankingStorage.js` e permitindo guardar o resultado no ecrã de fim de partida (`CameraOverlay.jsx`).

## Créditos

* **Dados e sprites de criaturas:** PokéAPI.
* **Gráficos e áudio do jogo:** elementos visuais desenhados por código no `canvas` e efeitos sonoros geridos em `soundService.js`.

## Declaração de uso de IA

* **Ferramentas utilizadas:** assistentes de IA para apoio ao desenvolvimento e revisão do projeto.
* **Partes do projeto onde foi usada:** verificação de se o código estava correto, incluindo erros que possam ter existido com os desenhos e dados guardados, e verificação do `README.md`, se estava bem composto.
* **Alterações, correções e decisões da equipa:** o código gerado foi revisto e adaptado por ambos os membros do grupo para integrar com a arquitetura do projeto, corrigir sobreposições de estilo e garantir que toda a equipa compreende o funcionamento global do código.
