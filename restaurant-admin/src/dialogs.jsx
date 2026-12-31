import { useEffect, useRef, useState } from "react";
import { api, errorMessage } from "./api.js";
import { Button } from "./ui.jsx";

export function Dialog({ title, busy = false, close, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    const firstField = dialog.querySelector("input:not([type=checkbox]), textarea");
    firstField?.focus();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog ref={ref} id="editor" aria-labelledby="editor-title" onCancel={event => {
      event.preventDefault();
      if (!busy) close();
    }}>
      <div className="dialog-heading">
        <h2 id="editor-title">{title}</h2>
        <Button className="secondary small" disabled={busy} onClick={close}>Close</Button>
      </div>
      {children}
    </dialog>
  );
}

export function deleteDialog(path, label, detail) {
  return {
    title: "Delete " + label + "?",
    method: "DELETE", path, payload: () => undefined,
    fields: <p className="wide">{detail}</p>,
    submit: "Delete", success: label + " deleted.",
  };
}

export function EditDialog({ action, close, onSaved, handleExpired }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await api(action.path, {
        method: action.method,
        payload: await action.payload(new FormData(event.currentTarget)),
      });
      onSaved(action, data);
    } catch (failure) {
      if (!handleExpired(failure)) setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={action.title} busy={busy} close={close}>
      <form id="editor-form" method="dialog" onSubmit={save} onInvalid={e => {
        const parent = e.target.closest("details");
        if (parent) parent.open = true;
      }}>
        <div className="fields">{action.fields}</div>
        {error && <p className="notice error" role="alert">{error}</p>}
        <div className="dialog-actions">
          {action.method === "DELETE" && <Button disabled={busy} onClick={close}>Cancel</Button>}
          <Button type="submit" className={action.method === "DELETE" ? "danger solid" : "primary"} disabled={busy}>{action.submit}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function QrDialog({ table, close, handleExpired }) {
  const [url, setUrl] = useState(null);
  const [refresh, bump] = useState(0);
  const path = "tables/" + table.id + "/qr/";
  const [error, setError] = useState("");

  useEffect(() => {
    const request = new AbortController();
    let objectUrl;
    api(path, { image: true, signal: request.signal }).then(
      image => {
        if (request.signal.aborted) return;
        objectUrl = URL.createObjectURL(image);
        setUrl(objectUrl);
      },
      failure => {
        if (!request.signal.aborted && !handleExpired(failure)) setError(errorMessage(failure));
      },
    );
    return () => {
      request.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, refresh, handleExpired]);

  const label = "Table " + table.number;
  return (
    <Dialog title={label} close={close}>
      <div className="fields">
        {url ? <>
          <img className="qr-preview wide" src={url} alt={`QR code for ${label}`} />
          <a className="button primary wide" href={url} download={label + ".png"}>Download QR code</a>
          <Button onClick={() => window.print()}>Print</Button>
          <Button onClick={async () => {
            if (!confirm("Replace this code? Previously printed copies will stop working.")) return;
            try {
              await api(path, { method: "POST" });
              setUrl(null); setError(""); bump(n => n + 1);
            } catch (e) { setError(e.message); }
          }}>Replace QR</Button>
        </> : !error && <p className="wide muted" role="status">Loading table QR code…</p>}
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
    </Dialog>
  );
}
