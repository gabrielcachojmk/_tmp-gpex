"use client";

import { useEffect, useState } from "react";
import { IMAGE_CLASSES } from "@/lib/domain/catalog";
import type { DocumentationDTO, ImageDTO } from "@/lib/domain/dto";
import { api } from "@/lib/client/api";
import { IconChevron, IconPlus, IconX } from "../icons";
import { Modal } from "../ui";

export function ImagePanel({
  images,
  dateLabel,
  documentations,
  activeId,
  collapsed,
  onToggle,
  onChange,
}: {
  images: ImageDTO[];
  dateLabel: string;
  documentations: DocumentationDTO[];
  activeId: string;
  collapsed: boolean;
  onToggle: () => void;
  onChange: (images: ImageDTO[]) => void;
}) {
  const [active, setActive] = useState(images[0]?.id ?? "");
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const [lightbox, setLightbox] = useState(false);
  const [adding, setAdding] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [docId, setDocId] = useState(activeId);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const current = images.find((image) => image.id === active) ?? images[0];

  useEffect(() => {
    setActive((current) => (images.some((image) => image.id === current) ? current : images[0]?.id ?? ""));
    setDocId(activeId);
  }, [images, activeId]);

  async function classify(id: string, classification: string) {
    const data = await api<{ images: ImageDTO[] }>(`/api/images/${id}`, { method: "PATCH", body: JSON.stringify({ classification }) });
    onChange(data.images);
    setEditing(false);
  }

  async function remove(id: string) {
    if (!window.confirm("Remover esta imagem?")) return;
    const data = await api<{ images: ImageDTO[] }>(`/api/images/${id}`, { method: "DELETE" });
    onChange(data.images);
  }

  async function upload() {
    if (!files.length) return setError("Selecione ao menos uma imagem.");
    setError("");
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    try {
      const data = await api<{ images: ImageDTO[] }>(`/api/documentations/${docId}/images`, { method: "POST", body: form });
      if (docId === activeId) onChange(data.images);
      setFiles([]);
      setAdding(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível enviar.");
    }
  }

  if (collapsed) {
    return (
      <>
        <button type="button" className="card hidden min-h-[calc(100dvh-11.5rem)] w-11 flex-col items-center justify-center gap-4 py-6 lg:sticky lg:top-20 lg:flex" onClick={onToggle} aria-label="Mostrar imagens">
          <span className="text-sm font-semibold tracking-wide [writing-mode:vertical-rl]">Imagens</span>
          <IconChevron left className="h-4 w-4 text-muted" />
        </button>
        <button type="button" className="card flex w-full items-center justify-between px-4 py-3 lg:hidden" onClick={onToggle} aria-label="Mostrar imagens">
          <span className="font-semibold">Imagens</span>
          <IconChevron className="h-4 w-4 text-muted" />
        </button>
      </>
    );
  }

  return (
    <aside className="card p-3 lg:sticky lg:top-20 lg:max-h-[calc(100vh-8rem)] lg:overflow-auto">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">Imagens</h2>
        <div className="flex gap-1">
          <button type="button" className="rounded-lg p-1 text-primary hover:bg-lilac" aria-label="Adicionar fotos" onClick={() => setAdding(true)}><IconPlus /></button>
          <button type="button" className="hidden rounded-lg p-1 text-muted hover:bg-lilac lg:inline" aria-label="Recolher imagens" onClick={onToggle}><IconChevron left /></button>
        </div>
      </div>
      <button type="button" className="flex h-56 w-full items-center justify-center overflow-hidden rounded-xl bg-white" onClick={() => current && setLightbox(true)}>
        {current && !broken[current.id] ? (
          <img src={current.url} alt={current.name} className="max-h-full max-w-full object-contain" onError={() => setBroken((value) => ({ ...value, [current.id]: true }))} />
        ) : (
          <span className="text-sm text-muted">{current ? "Imagem indisponível" : "Nenhuma imagem nesta documentação."}</span>
        )}
      </button>
      {current ? (
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span>{dateLabel}</span>
            <button type="button" className="text-primary" aria-label="Editar classificação" onClick={() => setEditing((value) => !value)}>✎</button>
          </div>
          <p className="mt-1 text-xs font-semibold tracking-wide text-muted">{current.classification}</p>
          <p className="text-sm">{current.classificationLabel}</p>
          {editing ? (
            <select className="field mt-2" value={current.classification} onChange={(event) => void classify(current.id, event.target.value)}>
              {IMAGE_CLASSES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          ) : null}
          <button type="button" className="mt-2 text-xs font-semibold text-danger" onClick={() => void remove(current.id)}>Remover</button>
        </div>
      ) : null}
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {images.map((image) => (
          <button key={image.id} type="button" className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-white ${image.id === current?.id ? "ring-2 ring-primary" : "ring-1 ring-line"}`} onClick={() => setActive(image.id)}>
            {broken[image.id] ? <span className="px-1 text-[10px] text-muted">indisponível</span> : <img src={image.url} alt="" className="h-full w-full object-cover" onError={() => setBroken((value) => ({ ...value, [image.id]: true }))} />}
          </button>
        ))}
      </div>
      {lightbox && current && !broken[current.id] ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <button type="button" className="absolute right-4 top-4 text-white" aria-label="Fechar" onClick={() => setLightbox(false)}><IconX className="h-7 w-7" /></button>
          <img src={current.url} alt={current.name} className="max-h-full max-w-full object-contain" />
        </div>
      ) : null}
      <Modal open={adding} title="Adicionar fotos" onClose={() => setAdding(false)}>
        <label className="block">
          <span className="label">Documentação</span>
          <select className="field" value={docId} onChange={(event) => setDocId(event.target.value)}>
            {documentations.map((doc) => <option key={doc.id} value={doc.id}>{doc.selectorLabel}</option>)}
          </select>
        </label>
        <label className="mt-4 flex cursor-pointer flex-col items-center rounded-2xl border border-dashed border-primary/40 bg-lilac/40 px-4 py-8 text-center" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); setFiles(Array.from(event.dataTransfer.files)); }}>
          <span className="text-sm">Arraste as imagens ou clique para selecionar</span>
          <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
        </label>
        {files.length ? <p className="mt-2 text-sm text-muted">{files.length} arquivo(s) selecionado(s).</p> : <p className="mt-2 text-sm text-muted">Nenhuma foto selecionada ainda.</p>}
        {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={() => setAdding(false)}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={!files.length} onClick={() => void upload()}>Adicionar fotos</button>
        </div>
      </Modal>
    </aside>
  );
}
