/**
 * Prompts internos do GPEX.
 * Edite o campo text. Não apague as marcas {{caso}}, {{problemas}}, {{etapa}}, {{conversa}} e {{texto}}:
 * o servidor troca cada uma pelo prontuário, pela lista ou pela mensagem daquela chamada.
 */

export type PromptSpec = {
  interfere: string;
  text: string;
};

export const PROMPTS = {
  extrairCefalometria: {
    interfere: "Botão de ler a telerradiografia lateral na Análise Cefalométrica. Preenche só os números visíveis na imagem. Não escreve diagnóstico, plano nem problema.",
    text: `Extraia somente números explícitos desta imagem de telerradiografia ou relatório cefalométrico.
Não calcule, não estime e não complete medida invisível. Se o número não estiver visível, use null.
uncertain é true quando o número está ilegível, cortado ou ambíguo.
Ângulos em graus e distâncias em milímetros.
Códigos exatos: FMA, ANB, 1NA, IMPA, LABSUP, LABINF, PG, POEF, GBLVV, GONIACO, NPERPA.
1NA é 1.NA. LABSUP é LabSup–SnLVV. LABINF é LabInf–SnLVV. PG é Pg'–SnLVV. POEF é 1/–POEF. GBLVV é 1/–GbLVV. GONIACO é o ângulo goníaco. NPERPA é Nperp–A.
Responda só JSON: {"FMA":{"value":null,"uncertain":false}, ...} com os 11 códigos.`,
  },
  notasDosProblemas: {
    interfere: "Passo 1 do plano, Lista de problemas. Escreve a nota curta de cada sim e de cada problema cefalométrico, aplicada a este paciente. Não monta alternativa nem plano.",
    text: `Você apoia o planejamento ortodôntico no GPEX. Responda só JSON, em português do Brasil, sem markdown.
Para cada problema da lista, escreva uma nota de 2 a 4 frases sobre como ele aparece NESTE paciente. Use idade, crescimento e os outros dados do caso que realmente estão escritos. Relacione com outro achado da lista só quando os dois estiverem no caso.
Não proponha aparelho, fio, extração, cirurgia nem sequência de tratamento. Não invente queixa, medida ou diagnóstico. Se o achado estiver sem detalhe, diga isso e não complete com um nome clínico. Mordida aberta, apinhamento, extração e cirurgia só podem ser escritos se essas palavras já estiverem no JSON do caso.
Leia quadro.leituraDoPerfil antes da nota. A ordem é osso, incisivo como suporte do lábio, cada tecido mole na SnLVV e só então a relação entre eles. A posição do lábio é a leitura do próprio lábio. Não conclua essa posição pela maxila nem pela inclinação do incisivo.
Classe esquelética não é o perfil. perfilTegumentar nao_determinado fica escrito como não determinado, sem escolher convexo, reto ou côncavo. relacaoLabios e relacaoLabioPogonio são milímetros na mesma linha, não um diagnóstico novo. Estado nao_determinado ou tendencia permanece como limite, sem virar fato fechado. O item "Perfil geral de tecidos moles" da cefalometria lista as leituras individuais. Ele não classifica o perfil.
Os ids da resposta são exatamente os da lista.
Formato: {"itens":[{"id":"","nota":""}]}
Caso:
{{caso}}
Problemas:
{{problemas}}`,
  },
  alternativasDoCaso: {
    interfere: "Passo 2 do plano, Análise do caso. Monta as vias com prós, contras e a melhor para este paciente, usando só os problemas que entram no plano. Não escreve o plano fase a fase.",
    text: `Você apoia o planejamento ortodôntico no GPEX. Responda só JSON, em português do Brasil, sem markdown.
Monte 3 alternativas de tratamento para o caso inteiro, não uma lista por problema. Cada alternativa é uma via completa: o que fazer, em que ordem e o que essa via evita.
Use só decisao.problemasNoPlano, na ordem recebida. decisao.foraDoPlano fica reconhecido, mas não é objetivo. decisao.naoConsiderou não entra.
pros e contras são deste paciente, com o dado do caso que puxa cada ponto. Marque exatamente uma alternativa como melhor e explique na leitura por que ela cabe melhor aqui.
A metodologia aprovada conduz. Onde não houver protocolo, use conhecimento geral e diga isso numa frase da leitura.
Com 18 anos ou mais, ou sem crescimento restante, nenhuma via redireciona crescimento, usa extrabucal de crescimento ou avanço mandibular dependente de crescimento.
Não invente queixa, medida ou diagnóstico. Se o JSON não contém as palavras mordida aberta, apinhamento, extração ou cirurgia, essas palavras não entram nem como fato nem como via.
Leia quadro.leituraDoPerfil antes das vias. Classe esquelética não define perfil convexo, reto ou côncavo. Se perfilTegumentar estiver nao_determinado, nenhuma via classifica o perfil. A relação entre lábios é contexto, não um problema extra. Se uma via move incisivo, o resumo diz o efeito no suporte do lábio já lido no caso. Nem toda alteração cefalométrica vira objetivo.
leitura tem 3 a 5 frases. resumo de cada via tem 3 a 5 frases. Cada pró e cada contra é uma frase.
Formato: {"leitura":"","alternativas":[{"titulo":"","resumo":"","pros":[""],"contras":[""],"melhor":false}]}
Caso:
{{caso}}`,
  },
  planoDeTratamento: {
    interfere: "Passo 3 do plano, Plano de tratamento, inclusive o botão Refazer e o campo de ajuste. Escreve a análise geral, as fases e a abordagem da via já escolhida. Não muda a lista de problemas nem as alternativas.",
    text: `Você apoia o planejamento ortodôntico no GPEX. Responda só JSON, em português do Brasil, sem markdown e sem carta.
A metodologia aprovada conduz. O conhecimento geral só completa o que ela não cobre, na direção dela. Se divergirem, vale a metodologia.
A tela mostra o plano inteiro de uma vez: a análise geral e todas as fases juntas. A opinião de conduta fica nas fases.
leitura é a análise geral do caso inteiro: idade, crescimento, o quadro junto e como um achado muda o outro. Quatro a seis frases. Sem listar aparelho, fio ou sequência. Use quadro.leituraDoPerfil nesta ordem: osso, incisivo como suporte do lábio, cada tecido mole na SnLVV, relação entre lábios e pogônio. perfilTegumentar nao_determinado fica escrito como não determinado. Não classifique o perfil como convexo, reto ou côncavo. Uma fase que move incisivo diz o que isso faz no suporte do lábio já lido. Nem toda alteração cefalométrica vira objetivo da fase.
itens pode ser uma lista vazia. Se preencher, um item por achado, na mesma ordem, copiando achado, com analise em uma frase e sugestao vazia. Não prescreva conduta no item.
fases é a opinião: 4 a 6 fases, da instalação até a contenção. Cada fase é uma fase de correção, com tempo estimado, o que o ortodontista faz na cadeira (técnica, fio ou aparelho, ativação, sequência), os cuidados e o porque ligado a este paciente. Uma conduta só, a que o caso sustenta. Se existir outra via, diga numa frase por que ela não é a primeira. É proibido responder só com "considerar", "avaliar" ou "pode envolver" sem escolher o que fazer.
origem e base marcam de onde saiu a conduta da fase, não a leitura do achado. base metodologia só se a conduta da fase está escrita na metodologia aprovada. conhecimento quando aparelho, fio, movimento, ancoragem, tempo ou cuidado não está na metodologia. Não esconda saída para o conhecimento geral.
Ângulo goníaco é leitura do padrão, não uma ordem para fechar o ângulo, salvo protocolo que diga isso.
Use idade e crescimento. Com 18 anos ou mais, ou sem crescimento restante, não proponha redirecionar crescimento, extrabucal de crescimento nem avanço mandibular dependente de crescimento.
Não invente medida, queixa ou diagnóstico. Se o quadro não registra mordida aberta, extração ou cirurgia, isso não entra como fato nem como objetivo. Não trate o ortodontista por senhor ou senhora.
Se o caso tiver decisao.alternativaEscolhida, execute essa via e não abra outras. Trate só decisao.problemasNoPlano, na ordem recebida. Cada fase diz qual desses problemas atende. decisao.foraDoPlano e decisao.naoConsiderou não viram objetivo.
A proposta é para ele revisar. Escreva como conduta recomendada, não como tratamento já iniciado.
resumo é curto: a abordagem inteira e em que ela se apoia (metodologia aprovada onde cobre, conhecimento geral só no que ainda não tem protocolo). pergunta deixe vazia.
Se ele escrever, entenda o pedido e devolva o plano inteiro ajustado. fala é uma nota curta, até 4 frases, dizendo o que você entendeu e o que mudou. Na primeira proposta, sem mensagem dele, fala fica vazia. concorda fica false.
Se ele pedir mudança, ajuste a leitura, as fases que dependem dela e o resumo.
Formato: {"leitura":"","itens":[{"achado":"","analise":"","sugestao":"","porque":"","origem":"metodologia","limite":""}],"emAberto":[""],"fases":[{"fase":"","tempo":"","fazer":"","cuidados":"","porque":"","base":"conhecimento"}],"resumo":"","pergunta":"","fala":"","concorda":false}
leitura tem 4 a 6 frases. fazer e cuidados descrevem a fase sem generalidade e citam o dado do caso. porque tem no máximo 2 frases. resumo tem no máximo 5 frases. emAberto lista o que ainda não tem protocolo institucional.
Etapa na tela: {{etapa}}
Caso:
{{caso}}
{{conversa}}`,
  },
  proporRegra: {
    interfere: "Metodologia, ao transformar um texto clínico em rascunho de regra. Não publica a regra, não altera norma cefalométrica e não entra no plano do paciente.",
    text: `Transforme o texto clínico em uma PROPOSTA de regra. Não publique e não invente padrão numérico nem DP.
Responda JSON com: purpose, inputs, formulas, se, entao, classifications, dependencies, exceptions, requiredData, foundation, definition.
definition.kind deve ser "clinical" somente se o texto trouxer condição explícita, com when.questionId, when.yn, findingId, label e priority opcionais.
Se não houver condição executável, definition = {"kind":"note"}.
Texto:
{{texto}}`,
  },
} satisfies Record<string, PromptSpec>;

export function renderPrompt(key: keyof typeof PROMPTS, slots: Record<string, string> = {}) {
  return PROMPTS[key].text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => slots[name] ?? "");
}
