export const CAMPAIGN = {
  name: "Black Friday da IA",
  year: 2026,
  eyebrow: "ESQUENTA BLACK FRIDAY 2026",
  discount:
    "Até 75% de desconto em capacitação, mentoria e plataforma de IA para a sua empresa.",
  startsAt: "2026-11-27T08:00:00-03:00",
  endsAt: "2026-11-27T17:00:00-03:00",
  warmup: "09 a 26 de novembro de 2026",
  timezone: "Horário de Brasília",
  communityUrl: "https://chat.whatsapp.com/Fbtxj8pSOa74rTPJlRAbEU",
} as const;

export type ChallengeKey =
  | "equipe"
  | "lideranca"
  | "processos"
  | "integrado"
  | "nao-sei";

export type Challenge = {
  key: ChallengeKey;
  number: string;
  quote: string;
  description: string;
  path: string;
  cta: string;
};

export const CHALLENGES: Challenge[] = [
  {
    key: "equipe",
    number: "01",
    quote:
      "Minha equipe ainda precisa aprender a utilizar IA melhor no trabalho.",
    description:
      "Desenvolva habilidades práticas e crie uma adoção mais estruturada entre os colaboradores.",
    path: "IMERSÃO EM IA",
    cta: "CONHECER A IMERSÃO",
  },
  {
    key: "lideranca",
    number: "02",
    quote: "Minha liderança precisa entender onde e como implementar IA.",
    description:
      "Prepare quem define prioridades, processos, governança e investimentos antes de escalar tecnologia.",
    path: "MENTORIA EM IA PARA LÍDERES",
    cta: "CONHECER A MENTORIA",
  },
  {
    key: "processos",
    number: "03",
    quote: "Já entendemos IA. Agora precisamos colocá-la dentro dos processos.",
    description:
      "Conecte Inteligência Artificial a atividades, sistemas e processos empresariais com foco em execução.",
    path: "SON.IA",
    cta: "CONHECER A SON.IA",
  },
  {
    key: "integrado",
    number: "04",
    quote:
      "Precisamos desenvolver pessoas, liderança e tecnologia simultaneamente.",
    description:
      "Trabalhe os três pilares de forma coordenada para avançar em várias frentes ao mesmo tempo.",
    path: "IA 360°",
    cta: "CONHECER O IA 360°",
  },
];

export const CHALLENGE_OPTIONS: Array<{ value: ChallengeKey; label: string }> =
  [
    { value: "equipe", label: "Capacitar equipe" },
    { value: "lideranca", label: "Preparar liderança" },
    { value: "processos", label: "Aplicar IA aos processos" },
    { value: "integrado", label: "Trabalhar tudo de forma integrada" },
    { value: "nao-sei", label: "Ainda não sei" },
  ];

export const USE_CASES = [
  "Criar textos",
  "Resumir documentos",
  "Apoiar pesquisas",
  "Gerar ideias",
  "Apoiar tarefas individuais",
] as const;

export const IMPLEMENTATION_CAPABILITIES = [
  "Capacitar equipes",
  "Preparar lideranças",
  "Redesenhar processos",
  "Integrar sistemas",
  "Aplicar agentes de IA",
  "Criar métricas",
  "Estruturar governança",
  "Evoluir para escala",
] as const;

export type Offer = {
  id: "imersao" | "lideres" | "sonia" | "ia360";
  eyebrow: string;
  title: string;
  description: string;
  includes: string[];
  audience: string;
};

export const OFFERS: Offer[] = [
  {
    id: "imersao",
    eyebrow: "PESSOAS",
    title: "Imersão em IA",
    description:
      "Capacitação prática para transformar o primeiro contato com Inteligência Artificial em repertório de trabalho.",
    includes: [
      "Presencial e in company",
      "1 dia de duração",
      "Até 25 participantes",
    ],
    audience:
      "Para empresas que querem desenvolver habilidades práticas nas equipes.",
  },
  {
    id: "lideres",
    eyebrow: "LIDERANÇA",
    title: "Mentoria em IA para Líderes",
    description:
      "Mentoria estratégica para quem precisa decidir prioridades, governança e adoção de IA na organização.",
    includes: [
      "20 horas de mentoria",
      "Diagnóstico",
      "Roadmap de próximos passos",
    ],
    audience:
      "Para empresários, diretores, gestores e responsáveis por inovação, operações e tecnologia.",
  },
  {
    id: "sonia",
    eyebrow: "PROCESSOS + TECNOLOGIA",
    title: "SON.IA",
    description:
      "Plataforma de Inteligência Artificial para aplicar agentes de IA em processos empresariais.",
    includes: [
      "Módulos conforme escopo",
      "Agentes para atendimento e relacionamento",
      "Processos, integrações e tarefas em sistemas",
    ],
    audience: "Para empresas prontas para conectar IA à execução operacional.",
  },
  {
    id: "ia360",
    eyebrow: "INTEGRAÇÃO",
    title: "IA 360°",
    description:
      "A solução integrada para empresas que precisam avançar simultaneamente em pessoas, liderança e tecnologia.",
    includes: ["Imersão em IA", "Mentoria em IA para Líderes", "SON.IA"],
    audience:
      "Para organizações que querem trabalhar estratégia, pessoas e operação de forma coordenada.",
  },
];

export const FAQS: Array<{ question: string; answer: string }> = [
  {
    question: "O que é a Black Friday da IA da Onsmart.AI?",
    answer:
      "A Black Friday da IA 2026 é uma campanha B2B da Onsmart.AI para empresas que querem avançar na adoção de Inteligência Artificial. Ela reúne soluções relacionadas à capacitação de colaboradores, preparação de lideranças e aplicação de agentes de IA em processos empresariais.",
  },
  {
    question: "Quando acontece a Black Friday da IA 2026?",
    answer:
      "O esquenta acontece entre 09 e 26 de novembro de 2026. A janela principal será em 27 de novembro de 2026, com condições Black Friday e negociação comercial concentradas entre 08h e 17h, no horário de Brasília.",
  },
  {
    question: "Para quem é a Imersão em IA?",
    answer:
      "A Imersão em IA é voltada para empresas que querem desenvolver habilidades práticas de Inteligência Artificial entre seus colaboradores. O treinamento é presencial, realizado dentro da empresa, tem duração de um dia e pode atender até 25 participantes.",
  },
  {
    question: "O que está incluído na Mentoria em IA para Líderes?",
    answer:
      "A Mentoria em IA para Líderes possui 20 horas e contempla orientação estratégica, diagnóstico e roadmap. É direcionada a empresários, diretores, gestores e outras lideranças que precisam tomar decisões sobre aplicação, priorização, governança e adoção de Inteligência Artificial.",
  },
  {
    question: "O que é a SON.IA?",
    answer:
      "A SON.IA é a plataforma de Inteligência Artificial da Onsmart.AI para aplicação de agentes de IA em processos empresariais, conforme módulos e escopo contratado. Pode participar de atividades relacionadas a atendimento, comunicação, relacionamento, processos, integrações e execução de tarefas em sistemas.",
  },
  {
    question: "O que é o IA 360°?",
    answer:
      "O IA 360° é a solução integrada da campanha. Reúne Imersão em IA, Mentoria em IA para Líderes e SON.IA para empresas que precisam trabalhar simultaneamente desenvolvimento de pessoas, preparação da liderança e aplicação de Inteligência Artificial na operação.",
  },
  {
    question: "A campanha é voltada para empresas?",
    answer:
      "Sim. A Black Friday da IA foi estruturada como uma campanha B2B, direcionada especialmente a empresários, executivos, diretores, gestores e responsáveis por inovação, transformação digital, operações e tecnologia.",
  },
  {
    question: "Como receber as condições da Black Friday?",
    answer:
      "Durante o período de esquenta, entre para a comunidade da Black Friday da IA. Esse será o principal canal para conteúdos, orientações, atualizações e comunicação das condições da campanha.",
  },
  {
    question: "Quando as ofertas serão liberadas?",
    answer:
      "A janela principal da Black Friday da IA acontece em 27 de novembro de 2026. A negociação comercial será concentrada no período das 08h às 17h, conforme o calendário oficial da campanha.",
  },
  {
    question: "Como saber qual solução é ideal para minha empresa?",
    answer:
      "Comece identificando o principal desafio atual. Se a prioridade é preparar colaboradores, considere a Imersão. Para liderança, a Mentoria em IA para Líderes. Para aplicação operacional, SON.IA. Para uma evolução integrada entre pessoas, liderança e tecnologia, conheça o IA 360°.",
  },
];

export type LeadFormInput = {
  name: string;
  company: string;
  role: string;
  email: string;
  whatsapp: string;
  challenge?: ChallengeKey;
  consent: boolean;
  website: string;
};
