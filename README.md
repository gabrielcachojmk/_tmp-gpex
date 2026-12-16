# GPEX

**O design das interfaces ainda está em fase inicial.** A intenção desta etapa é validar o fluxo e as funções. O visual vem depois, em cima do que já estiver certo no uso.

Planejamento ortodôntico guiado, em português do Brasil, no tom de consultório.

O ortodontista envia os exames. O sistema organiza medidas e perguntas, aplica a metodologia e devolve a lista de problemas e as vias de plano. O relatório é do clínico. O sistema apoia. A propriedade intelectual é o protocolo, não o pixel.

O GPEX não é um traçador cefalométrico, não é um chat solto em cima da radiografia e não prescreve sozinho.

## Como rodar

```bash
npm install
npm run dev
```

Abre em http://localhost:3000. O banco e as imagens nascem em `data/` na primeira execução. Essa pasta fica fora do git.

`npm run check` confere o núcleo numérico, a lista de problemas e a leitura do perfil, sem subir o servidor.

## Duas visões, sem login

O login está fora da frente até o MVP. Entrar no endereço cai direto na lista de pacientes.

No topo, **Usuário** é a visão do consultório. **Admin** abre a metodologia: regras, protocolos, queixas, testes e referências. A escolha fica num cookie deste navegador. A visão de usuário não entra em `/admin`.

O código de sessão, cookie assinado e tela de login continua no projeto para voltar no MVP. Não há senha no ambiente. O `.env.local` guarda só a chave da IA e o modelo.

## O que o clínico percorre

1. **Paciente.** Nome, nascimento, sexo, telefone e foto opcional.
2. **Planejamento.** Cada paciente pode ter mais de um. O rótulo é Planejamento 01, 02, e assim por diante.
3. **Documentação.** Data e fase: pré-tratamento, tratamento ativo, final ou contenção. Exige ao menos uma imagem. Até 24 arquivos por envio, 20 MB cada, JPG, PNG, WEBP ou GIF. HEIC é recusado. O clínico classifica cada imagem.
4. **Oito etapas do diagnóstico.** Queixa principal, análise cefalométrica, análise funcional, imagens radiográficas, dentes e oclusão, análise de modelos, face, estética do sorriso. Responder NÃO esconde o detalhe daquela pergunta. Salvar e avançar conclui a etapa.
5. **Análise**, em três passos, descrita mais abaixo. O item da barra lateral se chama Análise. Dentro do documento, o passo 3 continua se chamando Plano de tratamento.

A análise só abre quando as oito etapas estão concluídas e FMA e ANB estão preenchidos.

As imagens começam recolhidas numa faixa à direita, com a palavra Imagens na vertical, para o plano ter largura. Em tela estreita, a faixa vira uma barra horizontal.

## Arquitetura

Next.js 15 (App Router), React 19, TypeScript e Tailwind CSS v4. O banco é SQLite pelo `node:sqlite` do Node, em WAL, com chave estrangeira ligada. Não há Prisma. A conta cefalométrica e a lista de problemas rodam no processo, sem fila e sem serviço separado.

A API inteira passa por `src/app/api/[...path]/route.ts`. As páginas em `src/app/(clinic)` só montam a tela e leem o servidor. O cliente fala com `/api/...` por `src/lib/client/api.ts`.

```
src/app            páginas e a rota única da API
src/components     telas: pacientes, ficha, workspace, admin
src/lib/domain     regras puras: cefalometria, perguntas, problemas, perfil, revisão
src/lib/server     banco, arquivos, clínica, metodologia, IA, prompts
src/lib/client     fetch do navegador
data               gpex.db, uploads, photos (gitignored)
```

Três camadas não se misturam:

| Camada | Onde vive | O que faz |
| --- | --- | --- |
| Regra | `src/lib/domain` e regras com status aprovado | Conta, faixa, se é problema, o que esconder |
| Leitura | IA, conduzida pelo prontuário | Nota do caso, alternativas, plano |
| Metodologia | Admin, só o que está aprovado | Conduta da metodologia. Onde ela existe, ela manda |

O modelo não inventa norma, não muda desvio padrão e não publica regra.

## Dados

Um planejamento contém documentações. Cada documentação guarda as próprias imagens, respostas, medidas, conclusões e um único plano.

Tabelas principais: `patients`, `treatments`, `documentations`, `images`, `answers`, `stage_progress`, `ceph_measurements`, `ceph_meta`, `ceph_conclusions`, `plans`, `rules`, `protocols`, `complaints`, `analysis_runs`, `divergences`, `test_cases`, `rule_references`, `ceph_extractions`.

O plano guarda, além do texto, `chat_json` (a proposta e os ajustes), `review_json` (notas, o que o clínico considerou, o que ficou fora, alternativas e a via escolhida) e `problem_order_json` (a hierarquia). `walk_step` ficou da época em que o plano andava fase a fase. A tela não usa mais esse passo.

A conexão do banco fica em `globalThis`, então o recarregamento do modo dev não abre outro arquivo. Migrações pequenas, como as colunas novas de `plans`, rodam no fim de `db.ts` com `ALTER TABLE`.

## Cefalometria

Onze medidas, cada uma com norma, desvio padrão e faixas. O Z é `(medido − norma) / DP`.

| |Z| | Faixa | Símbolo |
| --- | --- | --- |
| menor que 1 | neutro | – |
| 1 a menos de 2 | leve | + ou − |
| 2 a menos de 3 | moderado | ++ ou −− |
| 3 ou mais | severo | +++ ou −−− |

Problema quando `|Z| ≥ 1`. O clínico pode desmarcar a conclusão. Se ele troca o texto, a conclusão fica manual e o valor do motor continua guardado para restaurar. A divergência entre os dois fica registrada.

Medidas e referências já cadastradas:

| Código | Medida | Norma | DP |
| --- | --- | --- | --- |
| FMA | FMA | 25° | 3° |
| ANB | ANB | 2° | 1,5° |
| 1NA | 1.NA | 22° | 2° |
| IMPA | IMPA | 93° | 3° |
| LABSUP | LabSup–SnLVV | +2 mm | 2 mm |
| LABINF | LabInf–SnLVV | 0 mm | 2 mm |
| PG | Pg'–SnLVV | −5 mm | 3 mm |
| POEF | 1/–POEF | 3 mm | 1 mm |
| GBLVV | 1/–GbLVV | +2 mm | 2 mm |
| GONIACO | Ângulo goníaco | 125° | 5° |
| NPERPA | Nperp–A | 0 mm | 2 mm |

O DP do lábio superior é 2, não 1. Essas normas entram como regras aprovadas na primeira abertura do banco. Mudar uma norma é versionar a regra, não editar o número na tela do paciente.

A direção de crescimento é sugerida pelo Z do FMA: horizontal favorável, equilibrado, vertical desfavorável ou muito desfavorável. Se o clínico escolher outra, a sugestão deixa de sobrescrever.

O botão de ler a telerradiografia lateral só preenche números visíveis na imagem classificada como lateral. Não diagnostica. Número ilegível volta como incerto.

## Leitura do perfil

A lista cefalométrica continua uma medida por linha. Além dela, o prontuário enviado à IA leva `quadro.leituraDoPerfil`, calculado em `src/lib/domain/profile.ts` antes de qualquer chamada.

A ordem é osso, incisivo como suporte do lábio, cada tecido mole na SnLVV, e só então a relação entre eles.

- Sagital vem do ANB. Vertical, do FMA. Maxila, do Nperp–A.
- A mandíbula no sentido anteroposterior fica **não determinado**. Não há medida só dela, e o ANB não diz se a discrepância é da maxila, da mandíbula ou das duas.
- A posição de cada lábio é a leitura daquele lábio. A inclinação do incisivo não fecha essa posição. Ela só entra como possível suporte.
- Quando os dois números existem, o bloco traz a diferença em milímetros entre lábio inferior e superior, e entre lábio inferior e pogônio, na mesma linha SnLVV. Isso é posição relativa, não um diagnóstico novo.
- O perfil tegumentar fica **não determinado**. Classe esquelética e lábio na linha não fecham convexo, reto ou côncavo.
- Medida marcada como incerta entra como **tendência**.

O item “Perfil geral de tecidos moles” da cefalometria junta as leituras individuais dos lábios. Ele não classifica o perfil.

## Os três passos da Análise

O estado da tela é local: lista, análise do caso, plano. O contexto acumula. A IA não recebe um achado isolado.

**1. Lista de problemas.** Entram o que foi respondido SIM e o que a cefalometria marcou como problema. NÃO não vira item. Cada etapa do diagnóstico é um cluster. A IA escreve uma nota curta de como aquele problema aparece neste paciente. Não é chat e não prescreve aparelho. O clínico marca se considera problema, sobe ou desce a hierarquia dentro do cluster, e marca o que não entra no plano.

A nota é pedida uma vez ao abrir, se ainda não houver nota. “Ler de novo” pede outra. Na leitura, uma frase que cite mordida aberta, apinhamento, extração ou cirurgia cai fora se essas palavras não estiverem nas respostas nem no rótulo do problema.

**2. Análise do caso.** Três vias para o caso inteiro, com prós, contras e uma marcada como a melhor. Usa só os problemas que entram no plano, na ordem escolhida. O clínico escolhe a via. Se a lista mudar depois, a tela avisa que a análise ficou defasada.

**3. Plano de tratamento.** Só nasce depois da via escolhida. Uma conduta, seguindo essa via e os problemas mantidos, na hierarquia. A análise geral e as fases aparecem juntas. O clínico pede ajuste por escrito e o plano inteiro volta reescrito. Confirmar grava o texto aceito e não chama a IA.

Com 18 anos ou mais, ou sem crescimento restante, nenhuma via redireciona crescimento, usa extrabucal de crescimento ou avança a mandíbula dependendo de crescimento. Ângulo goníaco é leitura do padrão, não uma ordem para fechar o ângulo, salvo protocolo que diga isso.

Cada fase carrega de onde saiu a conduta. O selo “Base de vocês” aparece quando a conduta está escrita num protocolo aprovado ligado àquele achado. Fora isso, o selo é “Base do modelo”. O selo não usa o rótulo que o modelo inventa para si.

## Regra, protocolo e prompt

Uma **regra** interpreta uma medida ou uma resposta. Uma regra cefalométrica traz norma, DP e faixas. Uma regra clínica diz quando uma resposta vira achado, ou quando uma pergunta se esconde. Status: rascunho, teste, aprovado, aposentado. Não se pula de rascunho para aprovado. Editar uma regra aprovada cria um rascunho novo. Só aprovado roda no consultório.

Um **protocolo** é a conduta da metodologia para um achado. Tem título, objetivo, alternativas, limites, contraindicações e os achados ligados, no formato `ceph:ANB` ou `q:relacao_ap`. Sem esse vínculo, o plano não acha o protocolo. Pode esconder a conduta se o significado de uma medida contiver um texto, para uma Classe I não receber a conduta de Classe III.

**Queixa** institucional vale para o consultório. Queixa pessoal nasce no caso. As três queixas de exemplo semeadas na primeira abertura são Bruxismo, Sorriso alto (gengival) e Apinhamento.

**Teste** guarda um caso de entrada e o resultado esperado, e roda o motor em cima dele. Não chama a IA.

**Referência** fica presa a uma regra: título, fonte e nota.

O botão “Gerar proposta”, em Admin → Regras → Colar texto clínico, transforma um texto de pelo menos 20 caracteres num rascunho de regra. Não publica, não altera norma e não entra no plano até alguém aprovar.

Os prompts ficam só em `src/lib/server/prompts.ts`. Cada um tem `interfere` (qual tela muda) e `text`. As marcas `{{caso}}`, `{{problemas}}`, `{{etapa}}`, `{{conversa}}` e `{{texto}}` são preenchidas no servidor. Editar o texto e salvar recarrega no modo dev.

| Prompt | Onde interfere |
| --- | --- |
| `extrairCefalometria` | Lê números da telerradiografia lateral |
| `notasDosProblemas` | Notas da lista |
| `alternativasDoCaso` | As três vias |
| `planoDeTratamento` | Análise geral, fases e ajuste |
| `proporRegra` | Rascunho de regra a partir de texto colado |

`{{caso}}` leva idade na data da documentação, sexo, fase, crescimento, estágio cervical, a metodologia aprovada, toda a cefalometria com valor (problema ou não), todas as respostas visíveis inclusive NÃO, os achados com os protocolos ligados, e a decisão: o que entra no plano, o que ficou de fora, o que o clínico não considerou, a via escolhida e a leitura da análise.

A IA sai por `src/lib/server/gemini.ts`. Se existir `OPENROUTER_API_KEY`, a chamada vai para o OpenRouter. O modelo é o de `OPENROUTER_MODEL`. Escolher um modelo no site do OpenRouter não muda o aplicativo. Sem essa chave, e com `GEMINI_API_KEY`, a chamada vai direto ao Gemini. Sem as duas, a tela avisa que a leitura automática não está disponível. A lista de problemas local continua funcionando, porque ela não depende da IA.

## O que ainda não está no produto

- Exportar o plano.
- O painel fixo de etiquetas diagnósticas (determinado, tendência, não determinado, inconclusivo). A leitura do perfil já existe no prontuário. A tela ainda não a mostra.
- Um catálogo de cerca de 90 títulos de protocolo foi discutido como lista de planejamento. Esses títulos não foram inseridos no banco.
- Login de verdade, previsto para o MVP. Até lá, a troca Usuário / Admin é a entrada.
