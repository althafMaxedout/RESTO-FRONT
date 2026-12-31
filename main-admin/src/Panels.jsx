import { Check, Pencil, UserRoundCog, X } from "lucide-react";
import { Access, Avatar, Button, Dialog, Ordering, dateLabel, ownerName } from "./ui.jsx";
import { titles } from "./forms.js";
import "./panels.css";

export function Drawer({title,close,busy=false,children}) {
  return <Dialog title={title} className="drawer" close={close}>
    <div className="drawer-head between"><h2>{title}</h2>
      <button className="icon" type="button" disabled={busy} aria-label="Close panel" onClick={close}><X size={19}/></button>
    </div>
    {children}
  </Dialog>;
}

export function Stepper({step,back}) {
  return <ol className="stepper">
    {["Restaurant","Location","Administrator","Review"].map((item,i)=>
      <li key={item} aria-current={step===i?"step":undefined} className={step>=i?"reached":""}>
        <button type="button" disabled={step<=i} aria-label={titles[i]} onClick={()=>back(i)}>
          <span>{i<step?<Check size={15}/>:i+1}</span>{item}
        </button>
      </li>)}
  </ol>;
}

function Section({title,rows,action=null}) {
  return <section className="surface info-card">
    <div className="between"><h3>{title}</h3>{action}</div>
    <dl>{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>)}</dl>
  </section>;
}
function locationInfo(r) {
  return [["Latitude",r.latitude],["Longitude",r.longitude],["Ordering radius",r.radius_m+" m"],["Customer ordering",<Ordering key="ordering" enabled={r.accepting_orders}/>]];
}
export function Review({values:v,back}) {
  const groups=[
    [["Name",v.name],["Address",v.address],["Phone",v.contact_phone]],
    locationInfo(v),
    [["Admin name",[v.owner_first_name,v.owner_last_name].filter(Boolean).join(" ")],["Login email",v.owner_email]]
  ];
  return <>{groups.map((rows,i)=><Section key={i} title={titles[i]} rows={rows}
    action={<button type="button" className="link" aria-label={"Edit "+titles[i]} onClick={()=>back(i)}><Pencil size={14}/>Edit</button>}/>)}</>;
}
export function Details({restaurant:r,open,close}) {
  const owner=r.owner;
  const region = [r.city,r.state,r.postal_code,r.country].filter(Boolean).join(", ");
  return <Drawer title="Restaurant details" close={close}>
    <div className="drawer-body">
      <div className="identity inline"><Avatar name={r.name} square/><div>
        <h2>{r.name}</h2><p>{r.address}</p>
        <div className="row"><Access owner={owner}/><Ordering enabled={r.accepting_orders}/></div>
      </div></div>
      <Section title="Restaurant information" rows={[
        ["Restaurant",r.name],["Phone",r.contact_phone],["Address",r.address],
        ...(region?[["Region",region]]:[]),...(r.email?[["Email",r.email]]:[]),
        ...(r.whatsapp?[["WhatsApp",r.whatsapp]]:[]),...(r.description?[["Description",r.description]]:[])
      ]}/>
      <Section title="Location & ordering" rows={[...locationInfo(r),["Location check",r.requires_location?"Required":"Off"],
        ["Automatic hours",r.automatic_hours?"Enabled":"Disabled"],["Accepting right now",r.open_now?"Yes":"No"]]}/>
      <Section title="Restaurant administrator" rows={owner ? [["Name",ownerName(owner)],["Login",owner.email || owner.username],
        ["Admin access",<Access key="access" owner={owner}/>]] : [["Admin access","Unassigned"]]}/>
      <Section title="Additional information" rows={[["Registered",dateLabel(r.registered_at)],["Time zone",r.time_zone],
        ["Currency",r.currency],["Payment methods",r.payment_methods?.join(", ").toUpperCase()]]}/>
    </div>
    <div className="drawer-foot row">
      {owner && <Button icon={UserRoundCog} onClick={()=>open("owner",r)}>Manage owner access</Button>}
      <Button className="primary" icon={Pencil} onClick={()=>open("edit",r)}>Edit restaurant</Button>
    </div>
  </Drawer>;
}
