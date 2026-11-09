import { FormEvent, useEffect, useState } from "react";
import { ArrowUpRight, Check, LoaderCircle } from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  CHALLENGE_OPTIONS,
  type ChallengeKey,
  type LeadFormInput,
} from "@shared/campaign";

type FormValues = Omit<LeadFormInput, "consent"> & { consent: boolean };
type FieldErrors = Partial<Record<keyof FormValues | "form", string>>;

type MutationResult = { success: boolean; redirectUrl: string };
type MutationState = {
  mutateAsync: (input: LeadFormInput) => Promise<MutationResult>;
  isPending: boolean;
};

type CampaignTrpc = {
  leads: {
    submit: { useMutation: () => MutationState };
  };
};

// O router público de leads é acrescentado pelo backend da campanha; este contrato local
// mantém o componente legível durante a construção incremental do frontend.
const campaignTrpc = trpc as unknown as CampaignTrpc;

const initialValues: FormValues = {
  name: "",
  company: "",
  role: "",
  email: "",
  whatsapp: "",
  challenge: undefined,
  consent: false,
  website: "",
};

function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

function validate(values: FormValues): FieldErrors {
  const errors: FieldErrors = {};
  if (values.name.trim().length < 2) errors.name = "Informe seu nome completo.";
  if (values.company.trim().length < 2)
    errors.company = "Informe o nome da empresa.";
  if (values.role.trim().length < 2) errors.role = "Informe seu cargo.";
  if (!/^\S+@\S+\.\S+$/.test(values.email.trim()))
    errors.email = "Informe um e-mail corporativo válido.";

  const whatsapp = digitsOnly(values.whatsapp);
  if (whatsapp.length < 10 || whatsapp.length > 15) {
    errors.whatsapp = "Use um WhatsApp com 10 a 15 dígitos, incluindo DDD.";
  }
  if (!values.consent)
    errors.consent = "Aceite o uso dos dados para continuar.";
  return errors;
}

export type LeadFormProps = {
  selectedChallenge?: ChallengeKey;
  onConsentChange?: (consented: boolean) => void;
};

export function LeadForm({
  selectedChallenge,
  onConsentChange,
}: LeadFormProps) {
  const [values, setValues] = useState<FormValues>(initialValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const submitMutation = campaignTrpc.leads.submit.useMutation();

  useEffect(() => {
    if (selectedChallenge) {
      setValues(current => ({ ...current, challenge: selectedChallenge }));
    }
  }, [selectedChallenge]);

  const updateField = <K extends keyof FormValues>(
    field: K,
    value: FormValues[K]
  ) => {
    setValues(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: undefined, form: undefined }));
    if (field === "consent") onConsentChange?.(Boolean(value));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(false);
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    try {
      const result = await submitMutation.mutateAsync({
        ...values,
        name: values.name.trim(),
        company: values.company.trim(),
        role: values.role.trim(),
        email: values.email.trim(),
        whatsapp: digitsOnly(values.whatsapp),
        website: values.website,
      });

      if (!result.success || !result.redirectUrl) {
        setErrors({
          form: "Não foi possível concluir agora. Revise seus dados e tente novamente.",
        });
        return;
      }

      setSubmitted(true);
      window.location.assign(result.redirectUrl);
    } catch {
      setErrors({
        form: "Não foi possível enviar agora. Seus dados continuam preenchidos; tente novamente.",
      });
    }
  };

  const errorId = (field: keyof FormValues) => `${field}-error`;

  return (
    <form
      className="campaign-lead-form"
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="lead-form-title"
    >
      <div className="campaign-form-heading">
        <div>
          <span className="campaign-kicker">LISTA VIP • ACESSO ANTECIPADO</span>
          <h2 id="lead-form-title">
            Entre na comunidade da Black Friday da IA.
          </h2>
        </div>
        <ArrowUpRight aria-hidden="true" size={22} />
      </div>
      <p className="campaign-form-intro">
        Receba conteúdos, orientações e as condições da campanha antes da janela
        principal.
      </p>

      <div className="campaign-form-grid">
        <label className="campaign-field">
          <span>
            Nome <b aria-hidden="true">*</b>
          </span>
          <input
            name="name"
            value={values.name}
            onChange={event => updateField("name", event.target.value)}
            autoComplete="name"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? errorId("name") : undefined}
            required
          />
          {errors.name && <small id={errorId("name")}>{errors.name}</small>}
        </label>
        <label className="campaign-field">
          <span>
            Empresa <b aria-hidden="true">*</b>
          </span>
          <input
            name="company"
            value={values.company}
            onChange={event => updateField("company", event.target.value)}
            autoComplete="organization"
            aria-invalid={Boolean(errors.company)}
            aria-describedby={errors.company ? errorId("company") : undefined}
            required
          />
          {errors.company && (
            <small id={errorId("company")}>{errors.company}</small>
          )}
        </label>
        <label className="campaign-field">
          <span>
            Cargo <b aria-hidden="true">*</b>
          </span>
          <input
            name="role"
            value={values.role}
            onChange={event => updateField("role", event.target.value)}
            autoComplete="organization-title"
            aria-invalid={Boolean(errors.role)}
            aria-describedby={errors.role ? errorId("role") : undefined}
            required
          />
          {errors.role && <small id={errorId("role")}>{errors.role}</small>}
        </label>
        <label className="campaign-field">
          <span>
            E-mail corporativo <b aria-hidden="true">*</b>
          </span>
          <input
            name="email"
            type="email"
            value={values.email}
            onChange={event => updateField("email", event.target.value)}
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? errorId("email") : undefined}
            required
          />
          {errors.email && <small id={errorId("email")}>{errors.email}</small>}
        </label>
        <label className="campaign-field">
          <span>
            WhatsApp <b aria-hidden="true">*</b>
          </span>
          <input
            name="whatsapp"
            type="tel"
            inputMode="tel"
            value={values.whatsapp}
            onChange={event => updateField("whatsapp", event.target.value)}
            autoComplete="tel"
            placeholder="(11) 99999-9999"
            aria-invalid={Boolean(errors.whatsapp)}
            aria-describedby={errors.whatsapp ? errorId("whatsapp") : undefined}
            required
          />
          {errors.whatsapp && (
            <small id={errorId("whatsapp")}>{errors.whatsapp}</small>
          )}
        </label>
        <label className="campaign-field">
          <span>
            Principal desafio <em>opcional</em>
          </span>
          <select
            name="challenge"
            value={values.challenge ?? ""}
            onChange={event =>
              updateField(
                "challenge",
                (event.target.value || undefined) as ChallengeKey | undefined
              )
            }
          >
            <option value="">Selecione uma opção</option>
            {CHALLENGE_OPTIONS.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="campaign-consent">
        <input
          type="checkbox"
          name="consent"
          checked={values.consent}
          onChange={event => updateField("consent", event.target.checked)}
          aria-invalid={Boolean(errors.consent)}
          aria-describedby={
            errors.consent ? errorId("consent") : "consent-note"
          }
        />
        <span>
          Autorizo o armazenamento dos dados informados e o contato da
          Onsmart.AI sobre esta campanha, conforme as informações abaixo.
        </span>
      </label>
      <details className="campaign-privacy-note" id="consent-note">
        <summary>Como usamos seus dados</summary>
        <p>
          Os dados informados serão armazenados no banco da campanha e poderão
          ser consultados pela responsável autorizada da Onsmart.AI para contato
          sobre a Black Friday da IA 2026. Cliques no diagnóstico são
          registrados de forma agregada, sem dados pessoais. Após o cadastro,
          você será direcionado ao WhatsApp, que possui suas próprias regras de
          privacidade. Para solicitações sobre seus dados, entre em contato com
          a Onsmart.AI pelos canais oficiais.
        </p>
      </details>
      {errors.consent && (
        <small className="campaign-form-error" id={errorId("consent")}>
          {errors.consent}
        </small>
      )}

      <input
        className="campaign-honeypot"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        name="website"
        value={values.website}
        onChange={event => updateField("website", event.target.value)}
      />

      <button
        className="campaign-button campaign-button--cyan campaign-form-submit"
        type="submit"
        disabled={submitMutation.isPending}
      >
        {submitMutation.isPending ? (
          <>
            <LoaderCircle
              className="campaign-spin"
              size={18}
              aria-hidden="true"
            />{" "}
            Enviando…
          </>
        ) : (
          <>
            <Check size={18} aria-hidden="true" /> Quero entrar na comunidade
          </>
        )}
      </button>
      <p
        className="campaign-form-status"
        aria-live="polite"
        role={errors.form || submitted ? "status" : undefined}
      >
        {submitMutation.isPending
          ? "Enviando seus dados com segurança…"
          : errors.form ||
            (submitted
              ? "Cadastro confirmado. Redirecionando para a comunidade…"
              : "Sem spam. Apenas a jornada da campanha e as informações que importam para sua empresa.")}
      </p>
    </form>
  );
}
