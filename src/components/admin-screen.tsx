"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminState } from "@/lib/server/admin";
import { api } from "@/lib/client/api";

type Tab = "regras" | "protocolos" | "queixas" | "testes" | "referencias";

export function AdminScreen({ state }: { state: AdminState }) {
  const [tab, setTab] = useState<Tab>("regras");
  const tabs: { id: Tab; label: string }[] = [
    { id: "regras", label: "Regras" },
    { id: "protocolos", label: "Protocolos" },
    { id: "queixas", label: "Queixas" },
    { id: "testes", label: "Testes" },
    { id: "referencias", label: "Referências" },
  ];
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6">
      <h1 className="text-2xl font-bold">Metodologia</h1>
      <p className="mt-1 text-sm text-muted">O consultório só executa o que estiver aprovado. A proposta da IA nasce como rascunho.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button key={item.id} type="button" className={tab === item.id ? "pill" : "pill"} aria-pressed={tab === item.id} onClick={() => setTab(item.id)}>{item.label}</button>
        ))}
      </div>
      <div className="mt-5">
        {tab === "regras" ? <Rules state={state} /> : null}
        {tab === "protocolos" ? <Protocols state={state} /> : null}
        {tab === "queixas" ? <Complaints state={state} /> : null}
        {tab === "testes" ? <Tests state={state} /> : null}
        {tab === "referencias" ? <References state={state} /> : null}
      </div>
    </main>
  );
}

function Rules({ state }: { state: AdminState }) {
  const router = useRouter();
  const [selected, setSelected] = useState(state.rules[0]?.id ?? "");
  const rule = state.rules.find((item) => item.id === selected);
  const [form, setForm] = useState<Record<string, string>>({});
  const [definition, setDefinition] = useState("{}");
  const [proposal, setProposal] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!rule) return;
    setForm({
      purpose: rule.purpose,
      inputs: rule.inputs,
      formulas: rule.formulas,
      se: rule.se,
      entao: rule.entao,
      classifications: rule.classifications,
      dependencies: rule.dependencies,
      exceptions: rule.exceptions,
      requiredData: rule.requiredData,
      foundation: rule.foundation,
    });
    setDefinition(JSON.stringify(rule.definition, null, 2));
  }, [rule]);

  async function save(extra: Record<string, unknown> = {}) {
    if (!rule) return;
    setMessage("");
    let parsed: unknown = rule.definition;
    try {
      parsed = JSON.parse(definition);
    } catch {
      setMessage("A definição executável não é um JSON válido.");
      return;
    }
    try {
      const result = await api<{ forked?: boolean }>(`/api/admin/rules/${rule.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ...form, definition: parsed, ...extra }),
      });
      setMessage(result.forked ? "A versão aprovada permanece. A edição virou um rascunho." : "Regra salva.");
      router.refresh();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Não foi possível salvar.");
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <aside className="card max-h-[70vh] overflow-auto p-3">
        <button type="button" className="btn btn-secondary mb-3 w-full" onClick={async () => {
          const created = await api<{ rule: { id: string } }>("/api/admin/rules", { method: "POST", body: JSON.stringify({ code: `regra-${Date.now().toString(36)}`, purpose: "Nova regra" }) });
          setSelected(created.rule.id);
          router.refresh();
        }}>Nova regra</button>
        {state.rules.map((item) => (
          <button key={item.id} type="button" className={`mb-1 block w-full rounded-lg px-2 py-2 text-left text-sm ${item.id === selected ? "bg-lilac" : ""}`} onClick={() => setSelected(item.id)}>
            <span className="font-semibold">{item.code}</span>
            <span className="mt-0.5 block text-xs text-muted">v{item.version} · {item.status}</span>
          </button>
        ))}
      </aside>
      <section className="card p-4">
        {rule ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">{rule.code} · versão {rule.version} · {rule.status}</p>
            {Object.entries({
              purpose: "Finalidade",
              inputs: "Entradas",
              formulas: "Fórmulas",
              se: "SE",
              entao: "ENTÃO",
              classifications: "Classificações",
              dependencies: "Dependências",
              exceptions: "Exceções",
              requiredData: "Dados obrigatórios",
              foundation: "Fundamentação",
            }).map(([key, label]) => (
              <label key={key} className="block">
                <span className="label">{label}</span>
                <textarea className="field min-h-16" value={form[key] ?? ""} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} />
              </label>
            ))}
            <label className="block">
              <span className="label">Definição executável (JSON)</span>
              <textarea className="field min-h-28 font-mono text-xs" value={definition} onChange={(event) => setDefinition(event.target.value)} />
              <span className="mt-1 block text-[13px] text-muted">Produção só lê definição aprovada nos formatos ceph-factor, clinical e visibility. Texto solto não vira conduta.</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={() => void save()}>Salvar</button>
              {rule.status === "rascunho" ? <button type="button" className="btn btn-secondary" onClick={() => void save({ status: "teste" })}>Enviar para teste</button> : null}
              {rule.status === "teste" ? <button type="button" className="btn btn-secondary" onClick={() => void save({ status: "aprovado" })}>Aprovar</button> : null}
              {rule.status === "teste" ? <button type="button" className="btn btn-secondary" onClick={() => void save({ status: "rascunho" })}>Voltar a rascunho</button> : null}
              {rule.status === "aprovado" ? <button type="button" className="btn btn-secondary" onClick={() => void save({ status: "aposentado" })}>Aposentar</button> : null}
            </div>
          </div>
        ) : <p className="text-sm text-muted">Nenhuma regra.</p>}
        <div className="mt-6 border-t border-line pt-4">
          <span className="label">Colar texto clínico</span>
          <textarea className="field min-h-24" value={proposal} onChange={(event) => setProposal(event.target.value)} placeholder="A proposta entra como rascunho. Nada é publicado sozinho." />
          <button type="button" className="btn btn-secondary mt-2" onClick={async () => {
            try {
              const result = await api<{ rule: { id: string } }>("/api/admin/rules/propose", { method: "POST", body: JSON.stringify({ text: proposal }) });
              setSelected(result.rule.id);
              setProposal("");
              setMessage("Proposta criada como rascunho.");
              router.refresh();
            } catch (caught) {
              setMessage(caught instanceof Error ? caught.message : "Não foi possível gerar a proposta.");
            }
          }}>Gerar proposta</button>
        </div>
        {message ? <p className="mt-3 text-sm text-muted">{message}</p> : null}
      </section>
    </div>
  );
}

function Protocols({ state }: { state: AdminState }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [objective, setObjective] = useState("");
  const [alternativesText, setAlternativesText] = useState("");
  const [limits, setLimits] = useState("");
  const [contraindications, setContraindications] = useState("");
  const [linkedText, setLinkedText] = useState("");
  const [hideText, setHideText] = useState("");
  const [message, setMessage] = useState("");

  async function create() {
    try {
      await api("/api/admin/protocols", {
        method: "POST",
        body: JSON.stringify({
          code: code || `protocolo-${Date.now().toString(36)}`,
          title,
          objective,
          alternativesText,
          limits,
          contraindications,
          linkedText,
          hideIfCephMeaningIncludes: hideText.trim() ? [{ code: "ANB", text: hideText.trim() }] : [],
        }),
      });
      setMessage("Protocolo criado como rascunho.");
      router.refresh();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Não foi possível criar.");
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card p-4">
        <h2 className="font-semibold">Cadastrados</h2>
        <div className="mt-3 space-y-2">
          {state.protocols.length === 0 ? <p className="text-sm text-muted">Nenhum protocolo. Sem cadastro aprovado, o plano diz “sem protocolo cadastrado”.</p> : null}
          {state.protocols.map((protocol) => (
            <article key={protocol.id} className="rounded-xl border border-line p-3 text-sm">
              <p className="font-semibold">{protocol.title}</p>
              <p className="text-xs text-muted">{protocol.code} · v{protocol.version} · {protocol.status}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {protocol.status === "rascunho" ? <button type="button" className="btn btn-secondary h-8" onClick={() => void api(`/api/admin/protocols/${protocol.id}`, { method: "PATCH", body: JSON.stringify({ status: "teste" }) }).then(() => router.refresh())}>Teste</button> : null}
                {protocol.status === "teste" ? <button type="button" className="btn btn-secondary h-8" onClick={() => void api(`/api/admin/protocols/${protocol.id}`, { method: "PATCH", body: JSON.stringify({ status: "aprovado" }) }).then(() => router.refresh())}>Aprovar</button> : null}
                {protocol.status === "aprovado" ? <button type="button" className="btn btn-secondary h-8" onClick={() => void api(`/api/admin/protocols/${protocol.id}`, { method: "PATCH", body: JSON.stringify({ status: "aposentado" }) }).then(() => router.refresh())}>Aposentar</button> : null}
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="card space-y-3 p-4">
        <h2 className="font-semibold">Novo protocolo</h2>
        <input className="field" placeholder="Código" value={code} onChange={(event) => setCode(event.target.value)} />
        <input className="field" placeholder="Título" value={title} onChange={(event) => setTitle(event.target.value)} />
        <textarea className="field min-h-16" placeholder="Objetivo" value={objective} onChange={(event) => setObjective(event.target.value)} />
        <textarea className="field min-h-20" placeholder="Alternativas, uma por linha" value={alternativesText} onChange={(event) => setAlternativesText(event.target.value)} />
        <textarea className="field min-h-16" placeholder="Limites" value={limits} onChange={(event) => setLimits(event.target.value)} />
        <textarea className="field min-h-16" placeholder="Contraindicações" value={contraindications} onChange={(event) => setContraindications(event.target.value)} />
        <textarea className="field min-h-16" placeholder="Achados ligados, um código por linha" value={linkedText} onChange={(event) => setLinkedText(event.target.value)} />
        <input className="field" placeholder="Esconder se o ANB contiver… ex. Classe I" value={hideText} onChange={(event) => setHideText(event.target.value)} />
        <button type="button" className="btn btn-primary" onClick={() => void create()}>Salvar rascunho</button>
        {message ? <p className="text-sm text-muted">{message}</p> : null}
        <details className="text-xs text-muted">
          <summary>Códigos de achado</summary>
          <ul className="mt-2 max-h-40 overflow-auto">
            {state.findings.slice(0, 80).map((item) => <li key={item.id}>{item.id} — {item.label}</li>)}
          </ul>
        </details>
      </section>
    </div>
  );
}

function Complaints({ state }: { state: AdminState }) {
  const router = useRouter();
  const [label, setLabel] = useState("");
  return (
    <section className="card p-4">
      <div className="flex flex-wrap gap-2">
        <input className="field max-w-sm" placeholder="Nova queixa institucional" value={label} onChange={(event) => setLabel(event.target.value)} />
        <button type="button" className="btn btn-primary" onClick={async () => {
          await api("/api/admin/complaints", { method: "POST", body: JSON.stringify({ label }) });
          setLabel("");
          router.refresh();
        }}>Adicionar</button>
      </div>
      <ul className="mt-4 divide-y divide-line">
        {state.complaints.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span>{item.label} <span className="text-muted">· {item.scope} · {item.status}</span></span>
            {item.status === "aprovado" ? <button type="button" className="text-danger" onClick={async () => { await api(`/api/admin/complaints/${item.id}`, { method: "DELETE" }); router.refresh(); }}>Aposentar</button> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Tests({ state }: { state: AdminState }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [input, setInput] = useState('{"measurements":{"FMA":25,"ANB":2}}');
  const [expected, setExpected] = useState('{"meanings":{"ANB":"Classe I esquelética"}}');
  const [message, setMessage] = useState("");
  return (
    <div className="space-y-4">
      <section className="card space-y-3 p-4">
        <h2 className="font-semibold">Novo caso</h2>
        <input className="field" placeholder="Nome" value={name} onChange={(event) => setName(event.target.value)} />
        <textarea className="field min-h-20 font-mono text-xs" value={input} onChange={(event) => setInput(event.target.value)} />
        <textarea className="field min-h-20 font-mono text-xs" value={expected} onChange={(event) => setExpected(event.target.value)} />
        <button type="button" className="btn btn-primary" onClick={async () => {
          try {
            await api("/api/admin/tests", { method: "POST", body: JSON.stringify({ name, input: JSON.parse(input), expected: JSON.parse(expected) }) });
            setMessage("Caso guardado.");
            router.refresh();
          } catch (caught) {
            setMessage(caught instanceof Error ? caught.message : "JSON inválido.");
          }
        }}>Guardar</button>
        {message ? <p className="text-sm text-muted">{message}</p> : null}
      </section>
      {state.tests.map((test) => (
        <article key={test.id} className="card p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">{test.name}</h3>
            <button type="button" className="btn btn-secondary" onClick={async () => { await api(`/api/admin/tests/${test.id}/run`, { method: "POST" }); router.refresh(); }}>Rodar</button>
          </div>
          <p className="mt-1 text-muted">{test.match == null ? "Ainda não rodou." : test.match ? "Confere com o esperado." : "Divergiu do esperado."}</p>
        </article>
      ))}
      <section className="card p-4">
        <h2 className="font-semibold">Divergências do consultório</h2>
        {state.divergences.length === 0 ? <p className="mt-2 text-sm text-muted">Nenhuma conclusão manual diferente da sugestão.</p> : (
          <ul className="mt-2 space-y-2 text-sm">
            {state.divergences.map((item) => (
              <li key={item.id} className="rounded-lg border border-line p-2">
                <strong>{item.patient_name}</strong> · {item.factor_key}
                <p className="text-muted">Sugestão: {item.engine_value || "—"}</p>
                <p>Clínico: {item.clinician_value || "—"}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function References({ state }: { state: AdminState }) {
  const router = useRouter();
  const [ruleId, setRuleId] = useState(state.rules[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [note, setNote] = useState("");
  return (
    <section className="card p-4">
      <div className="grid gap-3 md:grid-cols-2">
        <select className="field" value={ruleId} onChange={(event) => setRuleId(event.target.value)}>
          {state.rules.map((rule) => <option key={rule.id} value={rule.id}>{rule.code} v{rule.version}</option>)}
        </select>
        <input className="field" placeholder="Título" value={title} onChange={(event) => setTitle(event.target.value)} />
        <input className="field" placeholder="Fonte" value={source} onChange={(event) => setSource(event.target.value)} />
        <input className="field" placeholder="Nota" value={note} onChange={(event) => setNote(event.target.value)} />
      </div>
      <button type="button" className="btn btn-primary mt-3" onClick={async () => {
        await api("/api/admin/references", { method: "POST", body: JSON.stringify({ ruleId, title, source, note }) });
        setTitle("");
        router.refresh();
      }}>Adicionar referência</button>
      {state.references.length === 0 ? <p className="mt-4 text-sm text-muted">Nenhuma referência cadastrada.</p> : (
        <ul className="mt-4 space-y-2 text-sm">
          {state.references.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 rounded-lg border border-line p-2">
              <span><strong>{item.title}</strong><span className="block text-muted">{item.source}</span></span>
              <button type="button" className="text-danger" onClick={async () => { await api(`/api/admin/references/${item.id}`, { method: "DELETE" }); router.refresh(); }}>Excluir</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
