import { useEffect, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  Check,
  ChevronRight,
  Circle,
  Gauge,
  Layers3,
  Network,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  Workflow,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Countdown } from "@/components/campaign/Countdown";
import { LeadForm } from "@/components/campaign/LeadForm";
import { MarqueeBand } from "@/components/campaign/MarqueeBand";
import {
  CAMPAIGN,
  CHALLENGES,
  FAQS,
  IMPLEMENTATION_CAPABILITIES,
  OFFERS,
  USE_CASES,
  type ChallengeKey,
} from "@shared/campaign";
import {
  BRAND_LOGO_URL,
  ONSMART_LOGO_URL,
  OPENAI_LOGO_URL,
  PHOTO_URL,
} from "@shared/assets";

type InterestMutation = {
  mutate: (input: { challenge: ChallengeKey }) => unknown;
};

type CampaignTrpc = {
  leads: {
    interest: { useMutation: () => InterestMutation };
  };
};

const campaignTrpc = trpc as unknown as CampaignTrpc;

const architecture = [
  {
    label: "PESSOAS",
    solution: "Imersão em IA",
    description: "Habilidades práticas para quem executa.",
    icon: Users,
  },
  {
    label: "LIDERANÇA",
    solution: "Mentoria em IA para Líderes",
    description: "Decisão, direção e governança.",
    icon: Target,
  },
  {
    label: "PROCESSOS + TECNOLOGIA",
    solution: "SON.IA",
    description: "Agentes aplicados à operação.",
    icon: Workflow,
  },
  {
    label: "INTEGRAÇÃO",
    solution: "IA 360°",
    description: "Pessoas, estratégia e tecnologia juntas.",
    icon: Network,
  },
];

const nowQuestions = [
  "Quem precisa ser capacitado?",
  "Quem define as prioridades?",
  "Qual processo deve ser trabalhado primeiro?",
  "Onde IA pode participar da execução?",
  "Como acompanhar resultados?",
  "Como criar governança?",
  "Como evoluir sem transformar IA em mais uma iniciativa isolada?",
];

const communityBenefits = [
  "Conteúdos e orientações para a jornada",
  "Informações e atualizações da campanha",
  "Apresentação das soluções Onsmart.AI",
  "Condições Black Friday e acesso antecipado",
];

const strategySequence = [
  "FERRAMENTAS",
  "CAPACITAÇÃO",
  "ESTRATÉGIA",
  "PROCESSOS",
  "AGENTES",
  "GOVERNANÇA",
  "ESCALA",
];

const challengeIcons: Record<ChallengeKey, typeof Users> = {
  equipe: Users,
  lideranca: Target,
  processos: Workflow,
  integrado: Network,
  "nao-sei": Gauge,
};

function BulletList({ items }: { items: readonly string[] }) {
  return (
    <ul className="campaign-bullet-list">
      {items.map(item => (
        <li key={item}>
          <Check size={15} aria-hidden="true" /> <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function SectionKicker({
  children,
  accent = "cyan",
}: {
  children: React.ReactNode;
  accent?: "cyan" | "purple";
}) {
  return (
    <span className={`campaign-kicker campaign-kicker--${accent}`}>
      {children}
    </span>
  );
}

export default function Home() {
  const [selectedChallenge, setSelectedChallenge] = useState<ChallengeKey>();
  const [consentGiven, setConsentGiven] = useState(false);
  const interestMutation = campaignTrpc.leads.interest.useMutation();

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("blackia-interest");
      if (saved && CHALLENGES.some(challenge => challenge.key === saved)) {
        setSelectedChallenge(saved as ChallengeKey);
      }
    } catch {
      // sessionStorage pode estar indisponível em navegadores restritos.
    }
  }, []);

  const selectChallenge = (challenge: ChallengeKey) => {
    setSelectedChallenge(challenge);
    try {
      interestMutation.mutate({ challenge });
      if (consentGiven) sessionStorage.setItem("blackia-interest", challenge);
    } catch {
      // O registro de interesse é best effort e nunca bloqueia a jornada.
    }
    const offerId = {
      equipe: "imersao",
      lideranca: "lideres",
      processos: "sonia",
      integrado: "ia360",
      "nao-sei": "solucoes",
    }[challenge];
    document.getElementById(offerId)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "start",
    });
  };

  const handleConsentChange = (consented: boolean) => {
    setConsentGiven(consented);
    try {
      if (!consented) sessionStorage.removeItem("blackia-interest");
      else if (selectedChallenge)
        sessionStorage.setItem("blackia-interest", selectedChallenge);
    } catch {
      // A memória da sessão continua sendo o fallback.
    }
  };

  return (
    <div className="campaign-page">
      <header className="campaign-header">
        <a
          className="campaign-wordmark"
          href="#inicio"
          aria-label="Onsmart.AI — início"
        >
          <img
            className="campaign-onsmart-logo"
            src={ONSMART_LOGO_URL}
            alt="Onsmart.AI"
          />
        </a>
        <nav className="campaign-nav" aria-label="Navegação principal">
          <a href="#comparativo">Como funciona</a>
          <a href="#solucoes">Soluções</a>
          <a href="#faq">FAQ</a>
        </nav>
        <a className="campaign-header-cta" href="#comunidade-formulario">
          Entrar na comunidade <ArrowUpRightIcon />
        </a>
      </header>

      <main>
        <section className="campaign-hero" id="inicio">
          <div className="campaign-hero__copy">
            <SectionKicker>{CAMPAIGN.eyebrow}</SectionKicker>
            <img
              className="campaign-hero-logo"
              src={BRAND_LOGO_URL}
              alt="Black Friday da IA"
            />
            <h1>
              Sua empresa já usa IA. Agora é hora de transformar uso em
              capacidade operacional.
            </h1>
            <p className="campaign-hero__lede">{CAMPAIGN.discount}</p>
            <div className="campaign-hero__actions">
              <a
                className="campaign-button campaign-button--cyan"
                href="#comunidade-formulario"
              >
                Quero entrar na comunidade{" "}
                <ArrowRight size={17} aria-hidden="true" />
              </a>
              <a className="campaign-text-link" href="#diagnostico">
                Descobrir o que minha empresa precisa{" "}
                <ArrowDownRight size={17} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="campaign-hero__visual">
            <div className="campaign-portrait-frame">
              <img src={PHOTO_URL} alt="Ricardo • Onsmart.AI" />
              <span className="campaign-portrait-label">
                Ricardo <i>•</i> Onsmart.AI
              </span>
            </div>
            <Countdown />
            <div className="campaign-hero__corner-note">
              IA aplicada
              <br />
              ao negócio <span>↗</span>
            </div>
          </div>
          <div className="campaign-hero__form-wrap" id="comunidade-formulario">
            <LeadForm
              selectedChallenge={selectedChallenge}
              onConsentChange={handleConsentChange}
            />
          </div>
        </section>

        <MarqueeBand tone="cyan" />

        <section
          className="campaign-section campaign-comparison"
          id="comparativo"
        >
          <div className="campaign-section-heading campaign-section-heading--split">
            <div>
              <SectionKicker accent="purple">
                DA FERRAMENTA À CAPACIDADE
              </SectionKicker>
              <h2>
                Ter acesso à IA não significa ter uma operação preparada para
                IA.
              </h2>
            </div>
            <div className="campaign-section-heading__aside">
              <p>
                Ferramentas são importantes. Mas a transformação empresarial
                começa quando o uso individual evolui para processos,
                estratégia, integração e governança.
              </p>
              <a className="campaign-text-link" href="#diagnostico">
                Quero identificar meu próximo passo{" "}
                <ArrowRight size={17} aria-hidden="true" />
              </a>
            </div>
          </div>
          <div className="campaign-compare-grid">
            <article className="campaign-compare-card campaign-compare-card--use">
              <div className="campaign-compare-card__top">
                <span>01</span>
                <span>USAR IA</span>
              </div>
              <h3>Uso individual</h3>
              <p>
                Hoje, colaboradores já usam ChatGPT, Copilot, Gemini, Claude e
                outras soluções para ganhar tempo em tarefas específicas.
              </p>
              <BulletList items={USE_CASES} />
            </article>
            <div className="campaign-compare-bridge" aria-hidden="true">
              <span>→</span>
              <small>evolução</small>
            </div>
            <article className="campaign-compare-card campaign-compare-card--build">
              <div className="campaign-compare-card__top">
                <span>02</span>
                <span>IMPLEMENTAR IA</span>
              </div>
              <h3>Capacidade empresarial</h3>
              <p>
                A pergunta para a liderança é outra: quanto da operação
                realmente mudou desde que sua empresa começou a usar IA?
              </p>
              <BulletList items={IMPLEMENTATION_CAPABILITIES} />
            </article>
          </div>
          <p className="campaign-section-closing">
            Ferramentas podem iniciar a jornada. Mas não representam, sozinhas,
            uma estratégia empresarial de IA.
          </p>
        </section>

        <section
          className="campaign-section campaign-diagnosis"
          id="diagnostico"
        >
          <div className="campaign-section-heading">
            <SectionKicker>DIAGNÓSTICO DE MATURIDADE</SectionKicker>
            <h2>Em qual desses desafios sua empresa está hoje?</h2>
            <p>
              Você não precisa começar por tudo. O primeiro passo é identificar
              onde está a principal lacuna.
            </p>
          </div>
          <div className="campaign-challenge-grid">
            {CHALLENGES.map(challenge => {
              const Icon = challengeIcons[challenge.key];
              const isSelected = selectedChallenge === challenge.key;
              return (
                <button
                  className={`campaign-challenge-card ${isSelected ? "is-selected" : ""}`}
                  type="button"
                  key={challenge.key}
                  onClick={() => selectChallenge(challenge.key)}
                  aria-pressed={isSelected}
                >
                  <span className="campaign-challenge-card__number">
                    {challenge.number}
                  </span>
                  <Icon size={25} strokeWidth={1.5} aria-hidden="true" />
                  <h3>“{challenge.quote}”</h3>
                  <p>{challenge.description}</p>
                  <span className="campaign-challenge-card__path">
                    Caminho sugerido <b>{challenge.path}</b>{" "}
                    <ChevronRight size={16} aria-hidden="true" />
                  </span>
                  <span className="campaign-challenge-card__cta">
                    {challenge.cta} <ArrowRight size={15} aria-hidden="true" />
                  </span>
                </button>
              );
            })}
          </div>
          <p className="campaign-section-note">
            <Sparkles size={17} aria-hidden="true" /> Ainda não sabe? Continue.
            O comparativo abaixo ajuda a entender as diferenças.
          </p>
        </section>

        <MarqueeBand tone="purple" />

        <section
          className="campaign-section campaign-architecture"
          id="como-funciona"
        >
          <div className="campaign-section-heading campaign-section-heading--split">
            <div>
              <SectionKicker accent="purple">
                ARQUITETURA DA TRANSFORMAÇÃO
              </SectionKicker>
              <h2>
                Inteligência Artificial gera mais valor quando diferentes partes
                da empresa evoluem juntas.
              </h2>
            </div>
            <p className="campaign-section-heading__aside">
              A jornada pode começar em pontos diferentes. O importante é
              entender qual capacidade precisa ser desenvolvida agora.
            </p>
          </div>
          <div className="campaign-architecture-line">
            {architecture.map((item, index) => {
              const Icon = item.icon;
              return (
                <div className="campaign-architecture-node" key={item.label}>
                  <div className="campaign-architecture-node__icon">
                    <Icon size={22} aria-hidden="true" />
                  </div>
                  <span>{item.label}</span>
                  <strong>{item.solution}</strong>
                  <p>{item.description}</p>
                  {index < architecture.length - 1 && (
                    <ArrowRight
                      className="campaign-architecture-arrow"
                      size={22}
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div className="campaign-architecture-copy">
            <p>
              Algumas empresas precisam começar preparando quem executa. Outras
              precisam preparar quem decide. Outras já possuem conhecimento
              suficiente e precisam colocar Inteligência Artificial dentro dos
              processos. E algumas precisam trabalhar as três dimensões de forma
              coordenada.
            </p>
            <a
              className="campaign-button campaign-button--outline"
              href="#solucoes"
            >
              Ver as soluções <ArrowRight size={17} aria-hidden="true" />
            </a>
          </div>
        </section>

        <section className="campaign-section campaign-offers" id="solucoes">
          <div className="campaign-section-heading campaign-section-heading--split">
            <div>
              <SectionKicker>AS QUATRO OFERTAS</SectionKicker>
              <h2>
                Quatro caminhos. Um objetivo: avançar a maturidade da sua
                empresa em IA.
              </h2>
            </div>
            <p className="campaign-section-heading__aside">
              Escolha o caminho mais compatível com o desafio atual da
              organização.
            </p>
          </div>
          <div className="campaign-offers-grid">
            {OFFERS.slice(0, 3).map(offer => (
              <article
                className="campaign-offer-card"
                key={offer.id}
                id={offer.id}
              >
                <div className="campaign-offer-card__top">
                  <span>{offer.eyebrow}</span>
                  <Layers3 size={21} aria-hidden="true" />
                </div>
                <h3>{offer.title}</h3>
                <p>{offer.description}</p>
                <BulletList items={offer.includes} />
                <footer>{offer.audience}</footer>
                <a
                  className="campaign-button campaign-button--outline campaign-offer-cta"
                  href="#comunidade-formulario"
                  onClick={() =>
                    setSelectedChallenge(
                      (
                        {
                          imersao: "equipe",
                          lideres: "lideranca",
                          sonia: "processos",
                          ia360: "integrado",
                        } as const
                      )[offer.id]
                    )
                  }
                >
                  Quero conhecer esta solução{" "}
                  <ArrowRight size={16} aria-hidden="true" />
                </a>
              </article>
            ))}
            <article
              className="campaign-offer-card campaign-offer-card--featured"
              id="ia360"
            >
              <div className="campaign-offer-card__top">
                <span>INTEGRAÇÃO</span>
                <span className="campaign-offer-card__index">04</span>
              </div>
              <div className="campaign-offer-featured__body">
                <div>
                  <h3>IA 360°</h3>
                  <p>
                    Para empresas que precisam avançar simultaneamente em
                    pessoas, liderança e tecnologia.
                  </p>
                </div>
                <div className="campaign-offer-featured__headline">
                  Prepare quem executa. Prepare quem decide. Coloque
                  Inteligência Artificial dentro da operação.
                </div>
              </div>
              <div className="campaign-offer-includes">
                <span>INCLUI</span>
                <b>Imersão em IA</b>
                <i>+</i>
                <b>Mentoria em IA para Líderes</b>
                <i>+</i>
                <b>SON.IA</b>
              </div>
              <footer>
                Indicado para empresas que querem trabalhar simultaneamente
                pessoas, estratégia e tecnologia.
              </footer>
              <a
                className="campaign-button campaign-button--cyan campaign-offer-cta"
                href="#comunidade-formulario"
                onClick={() => setSelectedChallenge("integrado")}
              >
                Quero conhecer o IA 360°{" "}
                <ArrowRight size={16} aria-hidden="true" />
              </a>
            </article>
          </div>
        </section>

        <section className="campaign-section campaign-now" id="por-que-agora">
          <div className="campaign-now__statement">
            <SectionKicker accent="purple">POR QUE AGORA?</SectionKicker>
            <h2>
              O próximo passo não é adotar IA por pressão. É decidir onde ela
              realmente faz sentido.
            </h2>
            <p>
              A popularização das ferramentas de IA colocou o tema dentro das
              empresas. Agora, a discussão precisa evoluir.
            </p>
            <div className="campaign-now__highlight">
              A Black Friday da IA foi criada para ajudar empresas a transformar
              essas perguntas em próximos passos concretos.
            </div>
          </div>
          <div className="campaign-now__questions">
            <span className="campaign-now__label">
              Não é apenas: “Qual ferramenta devemos contratar?”
            </span>
            <ul>
              {nowQuestions.map(question => (
                <li key={question}>
                  <Circle size={7} fill="currentColor" aria-hidden="true" />
                  {question}
                </li>
              ))}
            </ul>
          </div>
          <div
            className="campaign-strategy-sequence"
            aria-label="Sequência de transformação"
          >
            {strategySequence.map((item, index) => (
              <span key={item}>
                {item}
                {index < strategySequence.length - 1 && (
                  <ArrowRight size={14} aria-hidden="true" />
                )}
              </span>
            ))}
          </div>
        </section>

        <section
          className="campaign-section campaign-community"
          id="comunidade"
        >
          <div className="campaign-community__brand">
            <img
              className="campaign-community__logo"
              src={BRAND_LOGO_URL}
              alt="Black Friday da IA"
              width={926}
              height={483}
              loading="lazy"
            />
          </div>
          <div className="campaign-community__content">
            <SectionKicker>COMUNIDADE BLACK FRIDAY DA IA</SectionKicker>
            <h2>Entre para a comunidade exclusiva da Black Friday da IA.</h2>
            <p>
              Acompanhe o esquenta da campanha e receba as informações e
              condições da campanha, válidas de 27 a 30 de novembro, em primeira mão.
            </p>
            <div className="campaign-community__benefits">
              {communityBenefits.map(benefit => (
                <span key={benefit}>
                  <Check size={16} aria-hidden="true" />
                  {benefit}
                </span>
              ))}
            </div>
            <a
              className="campaign-button campaign-button--light"
              href="#comunidade-formulario"
            >
              Entrar na comunidade <ArrowRight size={17} aria-hidden="true" />
            </a>
            <small>
              A comunidade será utilizada como canal de comunicação e
              aquecimento da Black Friday da IA 2026.
            </small>
          </div>
          <div className="campaign-community__topics">
            <span>ALGUNS DOS TEMAS</span>
            <ul>
              {[
                "Mitos e verdades sobre IA",
                "Uso superficial de LLMs",
                "Mentoria em IA para Líderes",
                "Organização do trabalho",
                "Processos, automação e agentes",
                "Bastidores da Onsmart.AI",
              ].map(topic => (
                <li key={topic}>
                  {topic}
                  <ArrowUpRightIcon />
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="campaign-section campaign-about" id="sobre">
          <div>
            <SectionKicker accent="purple">SOBRE A ONSMART.AI</SectionKicker>
            <img
              className="campaign-onsmart-logo campaign-onsmart-logo--about"
              src={ONSMART_LOGO_URL}
              alt="Onsmart.AI"
              loading="lazy"
            />
            <h2>Inteligência Artificial aplicada aos negócios.</h2>
          </div>
          <div className="campaign-about__copy">
            <p>
              A Onsmart.AI ajuda empresas a transformar Inteligência Artificial
              em capacidade real de negócio, conectando estratégia, pessoas,
              processos, dados, sistemas e tecnologia.
            </p>
            <div className="campaign-openai-reference">
              <div className="campaign-openai-chip">
                <img src={OPENAI_LOGO_URL} alt="OpenAI" loading="lazy" />
              </div>
              <p>parceiros oficiais da OpenAI</p>
            </div>
          </div>
        </section>

        <section className="campaign-section campaign-faq" id="faq">
          <div className="campaign-section-heading campaign-section-heading--split">
            <div>
              <SectionKicker>FAQ</SectionKicker>
              <h2>As respostas para começar com clareza.</h2>
            </div>
            <p className="campaign-section-heading__aside">
              Tudo o que você precisa saber sobre a campanha, os caminhos e a
              aplicação de IA para empresas.
            </p>
          </div>
          <div className="campaign-faq-list">
            {FAQS.map((item, index) => (
              <details key={item.question} open={index === 0}>
                <summary>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  {item.question}
                  <ChevronRight size={20} aria-hidden="true" />
                </summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="campaign-final-cta">
          <SectionKicker accent="purple">
            O PRÓXIMO PASSO COMEÇA AGORA
          </SectionKicker>
          <h2>
            Não espere até 30 de novembro para descobrir o que sua empresa realmente
            precisa fazer com IA.
          </h2>
          <p>
            Entre para a comunidade da Black Friday da IA, acompanhe o esquenta
            e aproveite as condições, válidas até 30 de novembro, entendendo qual caminho faz sentido
            para sua organização.
          </p>
          <a
            className="campaign-button campaign-button--cyan"
            href="#comunidade-formulario"
          >
            Quero entrar na comunidade{" "}
            <ArrowRight size={17} aria-hidden="true" />
          </a>
        </section>
      </main>

      <footer className="campaign-footer">
        <span className="campaign-wordmark">
          <img
            className="campaign-onsmart-logo"
            src={ONSMART_LOGO_URL}
            alt="Onsmart.AI"
            loading="lazy"
          />
        </span>
        <span>Black Friday da IA 2026 • 27/11 (08h) a 30/11 (17h) • Brasília</span>
        <a href="#inicio">Voltar ao topo ↑</a>
      </footer>
      <a className="campaign-mobile-cta" href="#comunidade-formulario">
        Quero entrar na comunidade <ArrowUpRightIcon />
      </a>
    </div>
  );
}

function ArrowUpRightIcon() {
  return (
    <ArrowRight
      size={16}
      aria-hidden="true"
      className="campaign-arrow-up-right"
    />
  );
}
