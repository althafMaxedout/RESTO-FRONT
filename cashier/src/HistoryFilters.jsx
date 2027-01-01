import { useLayoutEffect, useRef, useState } from "react";
import {
  CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight,
  ChevronsLeft, ChevronsRight, RotateCcw, SlidersHorizontal, X,
} from "lucide-react";

const statuses = [["paid","Paid"],["cancelled","Cancelled"]];
const formatDay = new Intl.DateTimeFormat("en-GB", { day:"numeric", month:"short", year:"numeric", timeZone:"UTC" });
const formatMonth = new Intl.DateTimeFormat("en-GB", { month:"long", year:"numeric", timeZone:"UTC" });
const iso = date => date.toISOString().slice(0,10);
const dayOf = value => new Date(value + "T00:00:00Z");

// Native dialogs keep focus inside the active picker and return it to its trigger.
function Layer({ label, anchor = null, close, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector('[tabindex="0"]')?.focus({preventScroll:true});
    function position() {
      if (!anchor) return;
      const { left, top, bottom } = anchor.getBoundingClientRect();
      const { width, height } = dialog.getBoundingClientRect();
      const x = Math.max(10, Math.min(left, window.innerWidth - width - 10));
      const y = bottom + height + 16 <= window.innerHeight ? bottom + 6 :
        top >= height + 16 ? top - height - 6 : (window.innerHeight - height) / 2;
      dialog.style.left = x + "px";
      dialog.style.top = y + "px";
    }
    position();
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("resize", position);
      dialog.close();
    };
  }, [anchor]);

  return <dialog ref={ref} aria-label={label} className={anchor ? "filter-layer anchored" : "filter-layer"}
    onCancel={e => { e.preventDefault(); e.stopPropagation(); close(); }}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    {children}
  </dialog>;
}

function Choice({ label, value, options, change }) {
  const [anchor, show] = useState(null);
  const current = options.find(([key]) => key === value);
  function navigate(e, index) {
    const next = { ArrowDown:index+1, ArrowUp:index-1, Home:0, End:options.length-1 }[e.key];
    if (next == null) return;
    e.preventDefault();
    e.currentTarget.parentElement.children[(next + options.length) % options.length].focus();
  }
  return <div className="filter-field">
    <span>{label}</span>
    <button type="button" className="filter-value" aria-label={label + ", " + current[1]} aria-haspopup="dialog"
      aria-expanded={!!anchor} onClick={e => show(e.currentTarget)}>
      {current[1]}<ChevronDown/>
    </button>
    {anchor && <Layer label={label} anchor={anchor} close={() => show(null)}>
      <div role="listbox" aria-label={label} className="filter-choices" style={{minWidth:anchor.offsetWidth}}>
        {options.map(([key,name,Icon],i) => <button type="button" key={key} role="option"
          aria-selected={key === value} tabIndex={key === value ? 0 : -1}
          onKeyDown={e => navigate(e,i)} onClick={() => { change(key); show(null); }}>
          {Icon && <Icon/>}{name}{key === value && <Check className="option-check"/>}
        </button>)}
      </div>
    </Layer>}
  </div>;
}

function Calendar({ today, value, choose }) {
  const [cursor, move] = useState(() => dayOf(value || today));
  const active = useRef(null);
  const year = cursor.getUTCFullYear(), month = cursor.getUTCMonth();
  const date = (day, offset = 0) => new Date(Date.UTC(year, month + offset, day));
  const first = (date(1).getUTCDay() + 6) % 7;
  const focusDay = useRef(false);
  useLayoutEffect(() => {
    if (focusDay.current) active.current?.focus({ preventScroll:true });
    focusDay.current = false;
  }, [cursor]);
  function changeMonth(offset) {
    const last = date(0,offset+1).getUTCDate();
    move(date(Math.min(cursor.getUTCDate(),last), offset));
  }
  function navigate(e) {
    const offset = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7}[e.key];
    if (offset == null && !["PageUp","PageDown"].includes(e.key)) return;
    e.preventDefault();
    focusDay.current = true;
    if (offset != null) move(date(cursor.getUTCDate()+offset));
    else changeMonth((e.key === "PageUp" ? -1 : 1) * (e.shiftKey ? 12 : 1));
  }
  return <div className="filter-calendar">
    <div className="calendar-heading">
      <button type="button" aria-label="Previous year" onClick={() => changeMonth(-12)}><ChevronsLeft/></button>
      <button type="button" aria-label="Previous month" onClick={() => changeMonth(-1)}><ChevronLeft/></button>
      <strong aria-live="polite">{formatMonth.format(cursor)}</strong>
      <button type="button" aria-label="Next month" onClick={() => changeMonth(1)}><ChevronRight/></button>
      <button type="button" aria-label="Next year" onClick={() => changeMonth(12)}><ChevronsRight/></button>
    </div>
    <div className="calendar-days" role="group" aria-label="Choose day">
      {["Mo","Tu","We","Th","Fr","Sa","Su"].map(day => <small key={day} aria-hidden="true">{day}</small>)}
      {Array.from({length:42}, (_,i) => {
        const d = date(i-first+1), key = iso(d), focused = key === iso(cursor);
        return <button type="button" key={key} aria-label={formatDay.format(d)}
          className={d.getUTCMonth() === month ? "" : "adjacent"} aria-pressed={key === value}
          aria-current={key === today ? "date" : undefined} ref={focused ? active : null}
          tabIndex={focused ? 0 : -1} onKeyDown={navigate} onClick={() => choose(key)}>
          {d.getUTCDate()}
        </button>;
      })}
    </div>
    <div className="calendar-foot">
      <button type="button" onClick={() => choose("")}>Clear</button>
      <button type="button" onClick={() => choose(today)}>Today</button>
    </div>
  </div>;
}

function DateField({ label, value, change, today }) {
  const [anchor, show] = useState(null);
  const text = value ? formatDay.format(dayOf(value)) : "Any date";
  return <div className="filter-field">
    <span>{label}</span>
    <button type="button" className="filter-value" aria-label={label + ", " + text} aria-haspopup="dialog"
      aria-expanded={!!anchor} onClick={e => show(e.currentTarget)}>
      {text}<CalendarDays/>
    </button>
    {anchor && <Layer label={label + " date"} anchor={anchor} close={() => show(null)}>
      <Calendar today={today} value={value} choose={key => { change(key); show(null); }}/>
    </Layer>}
  </div>;
}

export default function HistoryFilters({ payments, query, methods, zone, apply, reset, close }) {
  const [fields, set] = useState(() => Object.fromEntries(new URLSearchParams(query)));
  const update = key => value => set(old => ({ ...old, [key]:value }));
  const today = new Date().toLocaleDateString("sv-SE", {timeZone:zone});
  const invalid = fields.start && fields.end && fields.start > fields.end;
  const choices = [["","Any"], ...methods.map(([icon,key,name]) => [key,name,icon])];
  return <Layer label="Filters" close={close}>
    <form id="history-filters" onSubmit={e => {
      e.preventDefault();
      if (invalid) return;
      const params = new URLSearchParams();
      for (const [key,value] of Object.entries(fields)) if (value) params.set(key,value);
      apply(params);
    }}>
      <header><SlidersHorizontal/><h2>Filters</h2>
        <button type="button" aria-label="Close filters" onClick={close}><X/></button>
      </header>
      <div className="history-fields">
        <label>Table<input name="table" min="1" type="number" inputMode="numeric" placeholder="Any"
          value={fields.table || ""} onChange={e => update("table")(e.target.value)}/></label>
        <label>Seat<input name="seat" min="1" type="number" inputMode="numeric" placeholder="Any"
          value={fields.seat || ""} onChange={e => update("seat")(e.target.value)}/></label>
        {!payments && <Choice label="Status" options={statuses} value={fields.status || "paid"} change={update("status")}/>}
        <Choice label="Method" options={choices} value={fields.method || ""} change={update("method")}/>
        <DateField label="From" value={fields.start} today={today} change={update("start")}/>
        <DateField label="To" value={fields.end} today={today} change={update("end")}/>
      </div>
      {invalid && <p role="alert">The end date must be on or after the start date.</p>}
      <footer>
        <button type="button" onClick={reset}><RotateCcw/>Reset</button>
        <button className="primary" disabled={!!invalid} type="submit">Apply filters</button>
      </footer>
    </form>
  </Layer>;
}
