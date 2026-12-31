import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, LoaderCircle, Moon, Plus, Store, Sun, TriangleAlert } from "lucide-react";

export const ownerName = owner => [owner?.first_name,owner?.last_name].filter(Boolean).join(" ");
export const dateLabel = value => value ? new Date(value).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"}) : "Unavailable";

export function Brand({ dark=false }) {
  return <div className={"brand" + (dark ? " on-dark" : "")}>
    <svg aria-hidden="true"><image href="/mark.svg" width="40" height="40"/></svg>
    <div><strong>Platform</strong><small>Administration</small></div>
  </div>;
}

export function Avatar({ name, square=false }) {
  const words = name?.trim().split(/\s+/) || [];
  const initials = words.length > 1 ? words[0][0] + words.at(-1)[0] : words[0]?.slice(0,2);
  return <span aria-hidden="true" className={"avatar" + (square ? " square" : "")}>{initials?.toUpperCase() || <Store size={17}/>}</span>;
}

export function Access({ owner }) {
  return <span className={"badge " + (!owner ? "" : owner.is_active ? "good" : "bad")}>
    {!owner ? "Unassigned" : owner.is_active ? "Active" : "Disabled"}</span>;
}
export function Ordering({ enabled }) {
  return <span className={"badge " + (enabled ? "good" : "warn")}>{enabled ? "Open" : "Paused"}</span>;
}
export function Theme({ theme, toggle }) {
  const label = theme === "dark" ? "Use light theme" : "Use dark theme";
  return <button type="button" className="icon" aria-label={label} title={label} onClick={toggle}>
    {theme === "dark" ? <Sun size={19}/> : <Moon size={19}/>}</button>;
}

/** @param {import('react').ButtonHTMLAttributes<HTMLButtonElement> & {busy?:boolean, icon?:typeof ArrowRight}} props */
export function Button({ busy=false, icon: Icon=null, children, className="", type="button", ...props }) {
  return <button type={type} className={"btn " + className} {...props} disabled={busy || props.disabled}>
    {busy ? <LoaderCircle size={17} className="spin"/> : Icon && <Icon size={17}/>}{children}</button>;
}
export function Header({ title, description, add=null, children=null }) {
  return <div className="headline between">
    <div><h1>{title}</h1><p>{description}</p></div>
    <div className="row">{children}{add && <Button className="primary" icon={Plus} onClick={add}>Add restaurant</Button>}</div>
  </div>;
}

export function Field({ label, type="text", error="", optional=false, hint="", icon:Icon=null, ...props }) {
  const id = useId();
  const [visible, show] = useState(false);
  const password = type === "password";
  const Input = type === "textarea" ? "textarea" : "input";
  return <div className="field">
    <label htmlFor={id}>{label}{optional && <small>Optional</small>}</label>
    <div className="field-control">
      {Icon && <Icon size={18}/>}
      <Input id={id} type={password && visible ? "text" : type} {...props} aria-invalid={!!error}
        aria-describedby={error || hint ? id + "-hint" : undefined}/>
      {password && <button className="icon" type="button" aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
        aria-pressed={visible} onClick={() => show(!visible)}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button>}
    </div>
    {(error || hint) && <small className={error ? "error" : ""} id={id+"-hint"}>{error || hint}</small>}
  </div>;
}

export function Dialog({ title, className, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-label={title} className={className} onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => {
      if (e.target !== ref.current) return;
      const box = ref.current.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close();
    }}>{children}</dialog>;
}
export function Confirm({ title, detail, action, accept, cancel, danger=false }) {
  return <Dialog className="confirm" title={title} close={cancel}>
    <span className={"avatar " + (danger ? "bad" : "info")}><TriangleAlert size={19}/></span>
    <h2>{title}</h2><p>{detail}</p>
    <div className="row"><Button onClick={cancel}>Cancel</Button>
      <Button className={danger ? "danger" : "primary"} onClick={accept}>{action}</Button></div>
  </Dialog>;
}
export function Loading() {
  return <div className="skeleton" role="status" aria-label="Loading">{Array.from({length:5},(_,i)=><div key={i}/>)}</div>;
}
export function ErrorBox({ error, retry=null }) {
  return <div className="notice bad" role="alert"><AlertCircle size={18}/><span>{error}</span>
    {retry && <Button className="compact" onClick={retry}>Retry</Button>}</div>;
}
export function Empty({ title, text, children=null, icon:Icon=Store }) {
  return <div className="empty"><span className="avatar square"><Icon size={22}/></span><h2>{title}</h2><p>{text}</p>{children}</div>;
}
export function Pagination({ count, size, page, change }) {
  const pages = Math.ceil(count/size);
  return <div className="pager between">
    <span>{((page-1)*size + 1).toLocaleString()}–{Math.min(page*size,count).toLocaleString()} of {count.toLocaleString()}</span>
    {pages > 1 && <div className="row">
      <Button className="compact" disabled={page <= 1} onClick={() => change(page-1)} aria-label="Previous page"><ArrowLeft size={16}/></Button>
      <span>Page {page} of {pages}</span>
      <Button className="compact" disabled={page >= pages} onClick={() => change(page+1)} aria-label="Next page"><ArrowRight size={16}/></Button>
    </div>}
  </div>;
}
