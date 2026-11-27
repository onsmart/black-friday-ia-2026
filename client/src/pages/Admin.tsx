import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import { trpc } from "@/lib/trpc";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Filter,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { LeadChallenge } from "@shared/leads";
import "../admin.css";

const CHALLENGES: Array<{ value: LeadChallenge; label: string }> = [
  { value: "equipe", label: "Equipe" },
  { value: "lideranca", label: "Liderança" },
  { value: "processos", label: "Processos" },
  { value: "integrado", label: "Integrado" },
  { value: "nao-sei", label: "Ainda não sei" },
];

const challengeLabel = new Map(
  CHALLENGES.map(item => [item.value, item.label])
);
const PAGE_SIZE = 50;

function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatNumber(value: number | undefined): string {
  return value === undefined
    ? "—"
    : new Intl.NumberFormat("pt-BR").format(value);
}

function DownloadCsv({
  csv,
  filename,
  onDone,
}: {
  csv: string;
  filename: string;
  onDone: () => void;
}) {
  useEffect(() => {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    onDone();
  }, [csv, filename, onDone]);

  return null;
}

function AdminMeta() {
  useEffect(() => {
    const existing = document.querySelector('meta[name="robots"]');
    const previousContent = existing?.getAttribute("content");
    const meta = existing ?? document.createElement("meta");
    meta.setAttribute("name", "robots");
    meta.setAttribute("content", "noindex,nofollow,noarchive");
    if (!existing) document.head.appendChild(meta);

    const previousTitle = document.title;
    document.title = "Painel de leads | Black Friday da IA 2026";
    return () => {
      document.title = previousTitle;
      if (
        existing &&
        previousContent !== null &&
        previousContent !== undefined
      ) {
        existing.setAttribute("content", previousContent);
      } else if (!existing) {
        meta.remove();
      }
    };
  }, []);

  return null;
}

function AccessGate({
  authenticated,
  configured,
  onLogin,
  onLogout,
  loginError,
}: {
  authenticated: boolean;
  configured: boolean;
  onLogin: (email: string, password: string) => Promise<void>;
  onLogout: () => void;
  loginError: string | null;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  return (
    <main className="admin-gate">
      <div className="admin-gate__glow" aria-hidden="true" />
      <div className="admin-gate__card">
        <div className="admin-mark">
          BF<span>IA</span>
        </div>
        <p className="admin-eyebrow">BLACK FRIDAY DA IA · 2026</p>
        <h1>{authenticated ? "Acesso restrito" : "Área administrativa"}</h1>
        <p className="admin-gate__copy">
          {authenticated
            ? "Esta conta não tem permissão para consultar os contatos da campanha."
            : "Entre com o e-mail e a senha da conta autorizada para acompanhar os contatos da campanha."}
        </p>
        {!authenticated && configured && (
          <form
            className="admin-login-form"
            onSubmit={async event => {
              event.preventDefault();
              setSubmitting(true);
              try {
                await onLogin(email, password);
                setPassword("");
              } finally {
                setSubmitting(false);
              }
            }}
          >
            <label>
              E-mail
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={event => setEmail(event.target.value)}
              />
            </label>
            <label>
              Senha
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={event => setPassword(event.target.value)}
              />
            </label>
            <button
              type="submit"
              className="admin-button admin-button--primary"
              disabled={submitting}
            >
              <LogIn size={17} aria-hidden="true" />
              {submitting ? "Entrando…" : "Entrar"}
            </button>
          </form>
        )}
        {authenticated && (
          <button
            type="button"
            className="admin-button admin-button--quiet"
            onClick={onLogout}
          >
            <LogOut size={17} aria-hidden="true" />
            Sair
          </button>
        )}
        {!configured && (
          <p className="admin-alert admin-alert--error">
            O login do painel ainda não foi configurado neste ambiente.
          </p>
        )}
        {loginError && (
          <p className="admin-alert admin-alert--error">{loginError}</p>
        )}
        <a className="admin-back-link" href="/">
          <ArrowLeft size={15} aria-hidden="true" /> Voltar para a landing page
        </a>
      </div>
    </main>
  );
}
export default function Admin() {
  const { user, loading: authLoading, signIn, logout } = useAuth();
  const utils = trpc.useUtils();
  const accessQuery = trpc.leads.access.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
    enabled: !authLoading,
  });
  const userId = user?.id ?? null;
  useEffect(() => {
    void utils.leads.invalidate();
  }, [userId, utils]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [challenge, setChallenge] = useState<LeadChallenge | "all">("all");
  const [page, setPage] = useState(1);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [download, setDownload] = useState<{
    csv: string;
    filename: string;
  } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [search, challenge]);

  const authorized = accessQuery.data?.authorized === true;
  const isCheckingAccess =
    authLoading || (accessQuery.isLoading && Boolean(user));
  const listInput = useMemo(
    () => ({
      search: search || undefined,
      challenge: challenge === "all" ? undefined : challenge,
      page,
      limit: PAGE_SIZE,
    }),
    [challenge, page, search]
  );
  const exportInput = useMemo(
    () => ({
      search: search || undefined,
      challenge: challenge === "all" ? undefined : challenge,
    }),
    [challenge, search]
  );
  const leadsQuery = trpc.leads.list.useQuery(listInput, {
    enabled: authorized,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const exportQuery = trpc.leads.export.useQuery(exportInput, {
    enabled: false,
    retry: false,
  });

  const handleLogin = async (email: string, password: string) => {
    setLoginError(null);
    try {
      await signIn(email, password);
    } catch {
      setLoginError("E-mail ou senha incorretos. Confira e tente novamente.");
    }
  };
  const handleExport = async () => {
    setExportError(null);
    setDownload(null);
    const result = await exportQuery.refetch();
    if (result.isError) {
      setExportError(
        result.error.message || "Não foi possível gerar o CSV. Tente novamente."
      );
      return;
    }
    if (result.isSuccess && result.data) setDownload(result.data);
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      setLoginError("Não foi possível encerrar a sessão. Tente novamente.");
    }
  };

  if (isCheckingAccess) {
    return (
      <>
        <AdminMeta />
        <main className="admin-gate">
          <div className="admin-gate__card admin-loading-card">
            <div className="admin-spinner" aria-hidden="true" />
            <p>Verificando sua sessão…</p>
          </div>
        </main>
      </>
    );
  }

  if (!authorized) {
    return (
      <>
        <AdminMeta />
        <AccessGate
          authenticated={Boolean(user)}
          configured={Boolean(supabase)}
          onLogin={handleLogin}
          onLogout={handleLogout}
          loginError={
            loginError ||
            (accessQuery.isError
              ? "Não foi possível verificar o acesso agora. Tente novamente."
              : null)
          }
        />
      </>
    );
  }

  const summary = leadsQuery.data?.summary;
  const rows = leadsQuery.data?.rows ?? [];

  return (
    <>
      <AdminMeta />
      {download && (
        <DownloadCsv
          csv={download.csv}
          filename={download.filename}
          onDone={() => setDownload(null)}
        />
      )}
      <main className="admin-shell">
        <header className="admin-header">
          <a
            className="admin-brand"
            href="/"
            aria-label="Voltar para a landing page"
          >
            <span className="admin-brand__badge">
              BF<span>IA</span>
            </span>
            <span>
              <strong>BLACK FRIDAY DA IA</strong>
              <small>painel de leads · 2026</small>
            </span>
          </a>
          <div className="admin-header__actions">
            <a className="admin-button admin-button--quiet" href="/">
              <ArrowLeft size={16} aria-hidden="true" /> Landing
            </a>
            <button
              type="button"
              className="admin-button admin-button--quiet"
              onClick={() => leadsQuery.refetch()}
              disabled={leadsQuery.isFetching}
            >
              <RefreshCw
                size={16}
                className={leadsQuery.isFetching ? "admin-spin" : ""}
                aria-hidden="true"
              />
              Atualizar
            </button>
            <button
              type="button"
              className="admin-button admin-button--quiet"
              onClick={handleLogout}
            >
              <LogOut size={16} aria-hidden="true" /> Sair
            </button>
          </div>
        </header>

        <section className="admin-content">
          <div className="admin-intro">
            <div>
              <p className="admin-eyebrow">VISÃO OPERACIONAL</p>
              <h1>Contatos que querem transformar IA em capacidade.</h1>
              <p>
                Acompanhe os sinais da campanha sem perder o contexto de cada
                desafio.
              </p>
            </div>
            <div className="admin-intro__signal">
              <span /> dados atualizados da base
            </div>
          </div>

          {leadsQuery.isError && (
            <div className="admin-alert admin-alert--error" role="alert">
              Não foi possível carregar os leads agora. Tente atualizar a
              página.
            </div>
          )}

          <section className="admin-kpis" aria-label="Indicadores da campanha">
            <article className="admin-kpi admin-kpi--cyan">
              <span>Total de leads</span>
              <strong>{formatNumber(summary?.totalLeads)}</strong>
              <small>todos os cadastros persistidos</small>
            </article>
            <article className="admin-kpi admin-kpi--purple">
              <span>Entraram hoje</span>
              <strong>{formatNumber(summary?.todayLeads)}</strong>
              <small>horário de Brasília</small>
            </article>
            <article className="admin-kpi">
              <span>Empresas únicas</span>
              <strong>{formatNumber(summary?.uniqueCompanies)}</strong>
              <small>por nome informado</small>
            </article>
            <article className="admin-kpi">
              <span>Interesses no diagnóstico</span>
              <strong>{formatNumber(summary?.totalInterest)}</strong>
              <small>eventos anônimos agregados</small>
            </article>
          </section>

          <section
            className="admin-panel admin-breakdown"
            aria-label="Desafios selecionados"
          >
            <div className="admin-panel__heading">
              <div>
                <p className="admin-eyebrow">SINAIS DO DIAGNÓSTICO</p>
                <h2>Desafios mais presentes</h2>
              </div>
              <span className="admin-last-update">
                Último lead: {formatDate(summary?.latestLeadAt)}
              </span>
            </div>
            <div className="admin-challenge-grid">
              {CHALLENGES.map(item => (
                <div className="admin-challenge" key={item.value}>
                  <div className="admin-challenge__label">
                    <span />
                    {item.label}
                  </div>
                  <strong>
                    {formatNumber(summary?.challengeLeads[item.value])}
                  </strong>
                  <small>
                    {formatNumber(summary?.challengeInterests[item.value])}{" "}
                    interesses
                  </small>
                </div>
              ))}
            </div>
          </section>

          <section className="admin-panel admin-leads-panel">
            <div className="admin-panel__heading admin-panel__heading--table">
              <div>
                <p className="admin-eyebrow">BASE DE CONTATOS</p>
                <h2>Leads capturados</h2>
              </div>
              <button
                type="button"
                className="admin-button admin-button--primary"
                onClick={handleExport}
                disabled={exportQuery.isFetching}
              >
                <Download size={16} aria-hidden="true" />
                {exportQuery.isFetching ? "Preparando…" : "Exportar CSV"}
              </button>
            </div>
            {exportError && (
              <p className="admin-alert admin-alert--error" role="alert">
                {exportError}
              </p>
            )}
            <p className="admin-last-update">
              O CSV inclui todos os contatos dos filtros selecionados, em
              arquivos de até 10.000 registros. Acima disso, refine os filtros;
              nenhum registro será omitido silenciosamente.
            </p>

            <div className="admin-filters">
              <label className="admin-search">
                <Search size={17} aria-hidden="true" />
                <span className="sr-only">Buscar leads</span>
                <input
                  type="search"
                  value={searchInput}
                  onChange={event => setSearchInput(event.target.value)}
                  placeholder="Buscar por nome, empresa, cargo ou e-mail"
                  maxLength={120}
                />
              </label>
              <label className="admin-select-wrap">
                <Filter size={16} aria-hidden="true" />
                <span className="sr-only">Filtrar por desafio</span>
                <select
                  value={challenge}
                  onChange={event =>
                    setChallenge(event.target.value as LeadChallenge | "all")
                  }
                >
                  <option value="all">Todos os desafios</option>
                  {CHALLENGES.map(item => (
                    <option value={item.value} key={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <span className="admin-result-count">
                {formatNumber(leadsQuery.data?.total)} resultado
                {leadsQuery.data?.total === 1 ? "" : "s"}
              </span>
            </div>

            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>Empresa</th>
                    <th>Cargo</th>
                    <th>E-mail</th>
                    <th>WhatsApp</th>
                    <th>Desafio</th>
                    <th>Data</th>
                  </tr>
                </thead>
                <tbody>
                  {leadsQuery.isLoading && (
                    <tr>
                      <td className="admin-table__state" colSpan={7}>
                        <div className="admin-spinner" />
                        Carregando leads…
                      </td>
                    </tr>
                  )}
                  {!leadsQuery.isLoading &&
                    !leadsQuery.isError &&
                    rows.length === 0 && (
                      <tr>
                        <td className="admin-table__state" colSpan={7}>
                          <Users size={22} aria-hidden="true" />
                          <strong>Nenhum lead encontrado</strong>
                          <span>
                            Ajuste os filtros ou aguarde novos cadastros.
                          </span>
                        </td>
                      </tr>
                    )}
                  {!leadsQuery.isLoading &&
                    rows.map(row => (
                      <tr key={row.id}>
                        <td data-label="Nome">
                          <strong>{row.name}</strong>
                        </td>
                        <td data-label="Empresa">{row.company}</td>
                        <td data-label="Cargo">{row.role}</td>
                        <td data-label="E-mail">
                          <a href={`mailto:${row.email}`}>{row.email}</a>
                        </td>
                        <td data-label="WhatsApp">{row.whatsapp}</td>
                        <td data-label="Desafio">
                          <span className="admin-tag">
                            {row.challenge
                              ? challengeLabel.get(row.challenge)
                              : "Não informado"}
                          </span>
                        </td>
                        <td data-label="Data">{formatDate(row.createdAt)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <footer className="admin-pagination">
              <span>
                Página {page} de{" "}
                {Math.max(
                  1,
                  Math.ceil((leadsQuery.data?.total ?? 0) / PAGE_SIZE)
                )}
              </span>
              <div>
                <button
                  type="button"
                  className="admin-page-button"
                  onClick={() => setPage(current => Math.max(1, current - 1))}
                  disabled={page === 1 || leadsQuery.isFetching}
                  aria-label="Página anterior"
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  type="button"
                  className="admin-page-button"
                  onClick={() => setPage(current => current + 1)}
                  disabled={!leadsQuery.data?.hasNext || leadsQuery.isFetching}
                  aria-label="Próxima página"
                >
                  <ArrowRight size={16} />
                </button>
              </div>
            </footer>
          </section>
        </section>
      </main>
    </>
  );
}
