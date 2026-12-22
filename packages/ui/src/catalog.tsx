"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Pencil, Plus, Search, X } from "lucide-react";
import { formatDecimal } from "@kindle-clover/shared";
import { formatThaiDate, formatThaiDateTime } from "@kindle-clover/shared/dates";

type Row = { id: string; [key: string]: string | number | boolean | null };
type Draft = Record<string, string | boolean>;
type Option = { value: string; label: string };
export type CatalogField = {
  key: string; label: string; type: "text" | "integer" | "decimal" | "select" | "checkbox" | "url" | "date" | "datetime";
  options?: Option[]; required?: boolean; hint?: string; maxLength?: number;
};
export type CatalogColumn = {
  key: string; label: string; type?: "status" | "price" | "link" | "date" | "datetime";
  values?: Record<string, string>;
};

type Editor = { id: string | null; values: Draft; requestId?: string };

function externalImage(value: Row[string]): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

function displayValue(row: Row, column: CatalogColumn): string {
  const value = row[column.key];
  if (value === null || value === undefined || value === "") return "—";
  if (column.values) return column.values[String(value)] ?? String(value);
  if (column.type === "price") return `฿${formatDecimal(String(value), 2)}`;
  if (column.type === "date") return formatThaiDate(String(value));
  if (column.type === "datetime") return formatThaiDateTime(String(value));
  return String(value);
}

function CatalogValue({ row, column }: { row: Row; column: CatalogColumn }) {
  if (column.type === "status") return <span className={`status-pill ${row[column.key] ? "status-pill--active" : ""}`}>{displayValue(row, column)}</span>;
  if (column.type === "link") {
    const url = externalImage(row[column.key]);
    return url ? <a href={url} rel="noreferrer noopener" target="_blank">ดูรูป</a> : "—";
  }
  return displayValue(row, column);
}

export function CatalogScreen({ title, addLabel, endpoint, rows, fields, columns, defaults, relatedLinks, unavailable, idempotentCreate, readOnlyField, createOnly }: {
  title: string;
  addLabel: string;
  endpoint: string;
  rows: Row[];
  fields: CatalogField[];
  columns: CatalogColumn[];
  defaults: Draft;
  relatedLinks?: { href: string; label: string }[];
  idempotentCreate?: boolean;
  createOnly?: boolean;
  readOnlyField?: string;
  unavailable?: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const editingKey = editor ? editor.id ?? "new" : null;
  useEffect(() => {
    if (!editingKey) return;
    formRef.current?.scrollIntoView({ block: "start" });
    formRef.current?.querySelector<HTMLElement>("input:not([type=checkbox]), select")?.focus({ preventScroll: true });
  }, [editingKey]);
  const search = query.trim().toLocaleLowerCase("th");
  const visible = rows.filter(row => !search || columns.some(column => displayValue(row, column).toLocaleLowerCase("th").includes(search)));

  function openEditor(row?: Row) {
    const values = { ...defaults };
    if (row) for (const field of fields) values[field.key] = field.type === "checkbox" ? Boolean(row[field.key]) : String(row[field.key] ?? "");
    setEditor({ id: row?.id ?? null, values, requestId: !row && idempotentCreate ? crypto.randomUUID() : undefined });
    setError(""); setFieldErrors({}); setNotice("");
  }

  function change(key: string, value: string | boolean) {
    setEditor(current => current ? { ...current, values: { ...current.values, [key]: value } } : current);
    setFieldErrors(current => ({ ...current, [key]: "" }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || pending) return;
    if (!navigator.onLine) { setError("ขณะนี้ออฟไลน์ กรุณาเชื่อมต่ออินเทอร์เน็ตก่อนบันทึก"); return; }
    setPending(true); setError(""); setFieldErrors({}); setNotice("");
    try {
      const body = { ...Object.fromEntries(fields.map(field => [field.key, field.type === "integer" ? Number(editor.values[field.key]) : editor.values[field.key]])), ...(editor.requestId ? { requestId: editor.requestId } : {}) };
      const response = await fetch(editor.id ? `${endpoint}/${editor.id}` : endpoint, {
        method: editor.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify(body),
      });
      if (response.status === 401) { router.replace("/login"); return; }
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string; fields?: Record<string, string> } | null;
        setError(result?.error ?? "บันทึกไม่สำเร็จ กรุณาลองใหม่");
        setFieldErrors(result?.fields ?? {});
        return;
      }
      setEditor(null); setNotice("บันทึกข้อมูลเรียบร้อย"); router.refresh();
    } catch { setError("ไม่สามารถเชื่อมต่อระบบได้ กรุณาตรวจสอบอินเทอร์เน็ตและลองใหม่"); }
    finally { setPending(false); }
  }

  return (
    <section className="catalog-screen" aria-labelledby="catalog-heading">
      <div className="page-heading catalog-heading">
        <div><h1 id="catalog-heading">{title}</h1><p>{rows.length.toLocaleString("th-TH")} รายการ</p></div>
        <div className="heading-actions">
          {relatedLinks?.map(link => <Link key={link.href} className="outline-button" href={link.href} prefetch={false}>{link.label}</Link>)}
          <button className="primary-button" type="button" onClick={() => openEditor()} disabled={Boolean(unavailable) || pending || Boolean(editor)}><Plus aria-hidden="true" size={19} />{addLabel}</button>
        </div>
      </div>
      {unavailable && <p className="catalog-message" role="status">{unavailable}</p>}
      {notice && <p className="catalog-success" role="status">{notice}</p>}
      {editor && <form ref={formRef} onSubmit={save} className="catalog-editor" aria-labelledby="editor-heading">
        <div className="editor-heading"><h2 id="editor-heading">{editor.id ? "แก้ไขรายการ" : addLabel}</h2><button type="button" className="subtle-button" onClick={() => setEditor(null)} disabled={pending} aria-label="ปิดฟอร์ม"><X size={20} aria-hidden="true" /></button></div>
        {error && <p role="alert" className="catalog-error">{error}</p>}
        <fieldset disabled={pending} className="editor-fields">
          {fields.map(field => {
            const id = `catalog-${field.key}`;
            const common = { id, name: field.key, "aria-invalid": Boolean(fieldErrors[field.key]), "aria-describedby": fieldErrors[field.key] ? `${id}-error` : field.hint ? `${id}-hint` : undefined };
            return <div key={field.key} className={field.type === "checkbox" ? "editor-field editor-field--checkbox" : "editor-field"}>
              {field.type === "checkbox" ? <label className="checkbox-label"><input {...common} type="checkbox" checked={Boolean(editor.values[field.key])} onChange={event => change(field.key, event.target.checked)} />{field.label}</label> : <>
                <label htmlFor={id}>{field.label}</label>
                {field.type === "select" ? <select {...common} value={String(editor.values[field.key])} onChange={event => change(field.key, event.target.value)} required={field.required}>
                  {!field.options?.some(option => option.value === "") && <option value="" disabled>เลือก{field.label}</option>}{field.options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select> : <input {...common} type={field.type === "integer" ? "number" : field.type === "url" ? "url" : field.type === "date" ? "date" : field.type === "datetime" ? "datetime-local" : "text"}
                  inputMode={field.type === "decimal" ? "decimal" : field.type === "integer" ? "numeric" : undefined}
                  min={field.type === "integer" ? 1 : undefined} step={field.type === "integer" ? 1 : undefined}
                  value={String(editor.values[field.key] ?? "")} onChange={event => change(field.key, event.target.value)}
                  required={field.required} maxLength={field.maxLength} />}
              </>}
              {field.hint && <small id={`${id}-hint`}>{field.hint}</small>}
              {fieldErrors[field.key] && <small id={`${id}-error`} className="field-error">{fieldErrors[field.key]}</small>}
            </div>;
          })}
        </fieldset>
        <div className="editor-actions"><button className="outline-button" type="button" onClick={() => setEditor(null)} disabled={pending}>ยกเลิก</button><button className="primary-button" type="submit" disabled={pending}>{pending ? "กำลังบันทึก…" : "บันทึก"}</button></div>
      </form>}
      <div className="catalog-list">
        <label className="catalog-search"><Search size={19} aria-hidden="true" /><input aria-label={`ค้นหา${title}`} placeholder={`ค้นหา${title}`} value={query} onChange={event => setQuery(event.target.value)} /></label>
        {visible.length === 0 ? <div className="catalog-empty"><p>{search ? "ไม่พบรายการที่ค้นหา" : "ยังไม่มีรายการ"}</p>{!search && !unavailable && <button className="subtle-button" onClick={() => openEditor()} type="button" disabled={pending || Boolean(editor)}>{addLabel}</button>}</div> :
          <table className="catalog-table"><thead><tr>{columns.map(column => <th scope="col" key={column.key}>{column.label}</th>)}{!createOnly && <th scope="col">จัดการ</th>}</tr></thead>
            <tbody>{visible.map(row => <tr key={row.id}>{columns.map(column => <td key={column.key} data-label={column.label} className={column.type === "price" ? "tabular-nums" : undefined}>
              <CatalogValue row={row} column={column} />
            </td>)}{!createOnly && <td className="catalog-row-action">{readOnlyField && row[readOnlyField] ? <span aria-label="แก้ไขไม่ได้">—</span> : <button type="button" className="subtle-button" onClick={() => openEditor(row)} disabled={pending || Boolean(editor)}><Pencil size={16} aria-hidden="true" />แก้ไข</button>}</td>}</tr>)}</tbody>
          </table>}
      </div>
    </section>
  );
}
