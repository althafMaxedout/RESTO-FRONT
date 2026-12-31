import { useState } from "react";
import { Button, Field, Panel } from "./ui.jsx";

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const sections = {
  business: { title: "Business details", fields: [
    ["name", "Restaurant name"], ["contact_phone", "Phone"], ["email", "Email", "email"],
    ["whatsapp", "WhatsApp"], ["description", "Description"], ["address", "Full address"],
    ["city", "City"], ["state", "State"], ["postal_code", "Postal code"], ["country", "Country"],
    ["time_zone", "Time zone"],
  ] },
  schedule: { title: "Business hours", fields: [["automatic_hours", "Apply opening hours automatically", "checkbox"]] },
  ordering: { title: "Dine-in orders", fields: [
    ["accepting_orders", "Accept new bills", "checkbox"], ["allow_additional", "Allow additional rounds", "checkbox"],
    ["auto_accept", "Automatically accept rounds", "checkbox"], ["instructions", "Allow special instructions", "checkbox"],
    ["max_quantity", "Maximum per product per round", "number", 1, 99],
  ] },
  location: { title: "Location verification", fields: [
    ["latitude", "Latitude", "number", -90, 90], ["longitude", "Longitude", "number", -180, 180],
    ["radius_m", "Ordering radius in metres", "number", 1, 1000], ["requires_location", "Require customer location", "checkbox"],
  ] },
  payments: { title: "Payment methods", fields: [
    ["upi_address", "Restaurant UPI payment address (optional, INR)"],
    ["receipt_registration", "Registration details on receipts"], ["receipt_footer", "Receipt footer"],
    ["cash", "Cash", "checkbox"], ["upi", "UPI", "checkbox"], ["card", "Card", "checkbox"],
    ["partial_payments", "Allow partial payments", "checkbox"], ["split_payments", "Allow split and combined payments", "checkbox"],
  ] },
};

function LocationButton() {
  const [notice, set] = useState("");
  return <div className="wide">
    <Button onClick={e => {
      const fields = e.currentTarget.form.elements;
      if (!navigator.geolocation) return set("Location requires a secure connection and location services.");
      set("Checking location…");
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        fields.latitude.value = coords.latitude.toFixed(6);
        fields.longitude.value = coords.longitude.toFixed(6);
        set("Location accuracy ±" + Math.ceil(coords.accuracy) + " metres. Verify before saving.");
      }, () => set("Location unavailable. Check permission or enter coordinates manually."), { enableHighAccuracy: true, timeout: 12000 });
    }}>Use current location</Button>
    <p role="status">{notice}</p>
  </div>;
}

function Hours({ restaurant }) {
  const [rows, update] = useState(restaurant.hours);
  return <div className="wide">
    <p className="hint">Enter service periods in local time. Add two periods for a break. An earlier closing time continues past midnight. Days without hours are closed.</p>
    {rows.map((row, i) => <div key={i} className="filters">
      {["day", "start", "end"].map(k => {
        const props = { name: k, value: row[k], "aria-label": k, required: true, onChange: e =>
          update(rows.map((r, n) => i === n ? { ...r, [k]: e.target.value } : r)) };
        return k === "day" ? <select key={k} {...props}>{days.map((d, n) => <option key={d} value={n}>{d}</option>)}</select> :
          <input key={k} type="time" {...props} />;
      })}
      <Button onClick={() => update(rows.filter((_, n) => n !== i))}>Remove</Button>
    </div>)}
    <Button onClick={() => update([...rows, { day: 0, start: "", end: "" }])}>Add service period</Button>
    <Field label="Holidays · comma-separated YYYY-MM-DD" name="holidays" defaultValue={restaurant.holidays.join(", ")} />
  </div>;
}

export default function Settings({ data, edit }) {
  return <div className="table-grid">
    <Panel className="panel-pad">
      <div className="spread"><h2>Menu appearance</h2><a className="button secondary" href="#appearance">Customise</a></div>
      <p className="hint">Set the logo, menu heading, colours and product layout customers see.</p>
    </Panel>
    {Object.entries(sections).map(([id, { title, fields }]) => {
      const value = key => key === "allow_additional" ? data[key] ?? data.accepting_orders : data[key];
      return <Panel key={id} className="panel-pad">
        <div className="spread"><h2>{title}</h2>
          <Button onClick={() => edit({ title, method: "PATCH", path: "restaurant/", submit: "Save changes",
            success: title + " saved.",
            fields: <>
              {fields.map(([name, label, type, min, max]) => type === "checkbox" ?
                <Field type="checkbox" key={name} name={name} label={label} defaultChecked={value(name)} /> :
                <Field key={name} name={name} label={label} type={type} min={min} max={max}
                  required={type === "number" || ["name", "time_zone", "address"].includes(name)}
                  step={["latitude", "longitude"].includes(name) ? ".000001" : undefined}
                  defaultValue={value(name)} list={name === "time_zone" ? "zones" : undefined} />)}
              {id === "business" && <datalist id="zones">{Intl.supportedValuesOf?.("timeZone").map(z => <option key={z}>{z}</option>)}</datalist>}
              {id === "location" && <LocationButton />}
              {id === "schedule" && <Hours restaurant={data} />}
            </>,
            payload(form) {
              const result = Object.fromEntries(fields.map(([k, , type]) => [k, type === "checkbox" ? form.has(k) : form.get(k)]));
              if (id === "schedule") {
                result.hours = form.getAll("day").map((day, i) => ({ day: Number(day), start: form.getAll("start")[i], end: form.getAll("end")[i] }));
                result.holidays = form.get("holidays").split(",").map(x => x.trim()).filter(Boolean);
              }
              return result;
            },
          })}>Edit</Button></div>
        {fields.filter(([k]) => value(k) !== "").map(([key, label]) => <div className="setting" key={key}>
          <span>{label}</span><strong>{typeof value(key) === "boolean" ? value(key) ? "On" : "Off" : value(key)}</strong>
        </div>)}
        {id === "schedule" && data.hours.map((p, i) => <p key={i}>{days[p.day]} · {p.start} – {p.end}</p>)}
      </Panel>;
    })}
  </div>;
}
