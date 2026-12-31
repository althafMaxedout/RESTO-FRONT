import { useState } from "react";
import { ArrowRight, CalendarDays, CirclePause, Plus, ShoppingBag, Store, UserCheck, UserMinus, UserRoundX } from "lucide-react";
import { useResource } from "./api.js";
import { Button, Empty, ErrorBox, Header, Loading } from "./ui.jsx";
import { Records } from "./Directory.jsx";
import { timeline } from "./data.js";
import "./dashboard.css";

function Stat({label,value,hint,icon:Icon,tone,action}) {
  return <button className="stat surface" onClick={action}>
    <div className="between"><span>{label}</span><span className={"avatar square "+tone}><Icon size={20}/></span></div>
    <strong>{value.toLocaleString()}</strong><small>{hint}</small>
  </button>;
}
function Trend({data}) {
  const [period,select] = useState("6m");
  const [hover,show] = useState(null);
  const series = timeline(data,period);
  const total = series.reduce((sum,item)=>sum+item.count,0);
  const max = Math.max(...series.map(p=>p.count),1);
  const step = Math.ceil(max/4);
  const rows = Math.min(4,Math.ceil(max/step));
  const x = i=>i*100/(series.length-1);
  const y = i=>100-series[i].count*100/(step*rows);
  const points = series.map((_,i)=>x(i)+","+y(i)).join(" ");
  const active = hover!=null && series[hover];
  return <section className="surface chart trend">
    <div className="between">
      <h2>Restaurant growth</h2>
      <select aria-label="Registration period" value={period} onChange={e=>{select(e.target.value);show(null);}}>
        <option value="7d">Last 7 days</option><option value="30d">Last 30 days</option>
        <option value="6m">Last 6 months</option><option value="12m">Last 12 months</option>
      </select>
    </div>
    <p><b>{total.toLocaleString()}</b> {total===1?"registration":"registrations"} in this period</p>
    <div className="plot" role="group" aria-label="Recorded restaurant registrations">
      {Array.from({length:rows+1},(_,i)=><span key={i} className="gridline" style={{bottom:(i*100/rows)+"%"}}><span>{i*step}</span></span>)}
      <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 100 100">
        <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--blue)" stopOpacity=".21"/><stop offset="1" stopColor="var(--blue)" stopOpacity=".015"/>
        </linearGradient></defs>
        <polygon points={"0,100 "+points+" 100,100"} fill="url(#fill)"/>
        <polyline points={points} fill="none" stroke="var(--blue)" strokeLinejoin="round" vectorEffect="non-scaling-stroke" strokeWidth="2.6"/>
      </svg>
      {series.map((item,i)=><button key={item.title}
        style={{left:x(i)+"%",width:100/(series.length-1)+"%"}}
        aria-label={item.title+", "+item.count+" registrations"}
        onFocus={()=>show(i)} onBlur={()=>show(null)} onPointerEnter={()=>show(i)} onPointerLeave={()=>show(null)} onClick={()=>show(i)}>
        {(series.length<13 || hover===i || item.count>0) && <span className="point" style={{top:y(i)+"%"}}/>}
        {(series.length!==30 || [0,6,12,18,24,29].includes(i)) && <span className={"tick "+(i%2?"odd":"even")}>{item.label}</span>}
      </button>)}
      {active && <div className={y(hover)<42?"tip below":"tip"} style={{left:Math.max(17,Math.min(83,x(hover)))+"%",top:y(hover)+"%"}}>
        {active.title}<strong>{active.count} {active.count===1?"registration":"registrations"}</strong></div>}
    </div>
    <small>Dates recorded for {data.coverage.toLocaleString()} of {data.total.toLocaleString()} restaurants.</small>
  </section>;
}
function Donut({data,go}) {
  const percent = data.enabled*100/data.total;
  return <section className="surface chart donut">
    <h2>Ordering status</h2>
    <figure>
      <svg viewBox="0 0 140 140" aria-hidden="true" fill="none" strokeWidth="15">
        <circle cx="70" cy="70" r="60" stroke="var(--orange)"/>
        <circle cx="70" cy="70" r="60" stroke="var(--blue)" pathLength="100" strokeDasharray={percent+" 100"} transform="rotate(-90 70 70)"/>
      </svg>
      <figcaption><strong>{data.total.toLocaleString()}</strong>Total restaurants</figcaption>
    </figure>
    {[[true,"Accepting orders",data.enabled],[false,"Ordering paused",data.total-data.enabled]].map(([enabled,label,n])=>
      <button className="between" key={String(label)} onClick={()=>go("restaurants",{ordering:enabled?"open":"paused"})}>
        <span className="inline"><i className="dot" style={{color:enabled?"var(--blue)":"var(--orange)"}}/>{label}</span><strong>{n.toLocaleString()}</strong>
      </button>)}
  </section>;
}
function Accounts({data,go}) {
  const items=[
    ["active","Active admins",data.active,UserCheck,"good"],
    ["disabled","Disabled admins",data.disabled,UserRoundX,"bad"],
    ["unassigned","No administrator",data.total-data.active-data.disabled,UserMinus,"warn"]
  ];
  return <section className="surface summary">
    <h2>Administrator access</h2>
    <p>Account status across restaurants</p>
    <div className="bar">{items.map(([key,,n])=><span key={key} className={key} style={{flexGrow:n}}/>)}</div>
    {items.map(([key,label,n,Icon,tone])=><button key={key} className="between" onClick={()=>go(key==="unassigned"?"restaurants":"administrators",{access:key})}>
      <span className="inline"><span className={"avatar square "+tone}><Icon size={16}/></span>{label}</span>
      <b>{n.toLocaleString()}</b>
    </button>)}
  </section>;
}

export default function Dashboard({user,go,open,version}) {
  const {data,error,retry} = useResource("overview/",version);
  function add(){ open("create"); }
  const all = ()=>go("restaurants");
  return <>
    <Header title="Dashboard" description={"Welcome back, "+user.username+"."} add={add}>
      <span className="inline today"><CalendarDays size={16}/>{new Date().toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short",year:"numeric"})}</span>
    </Header>
    {error ? <ErrorBox error={error} retry={retry}/> : !data ? <Loading/> : <>
      <section className="stats" aria-label="Platform totals">
        <Stat label="Total restaurants" value={data.total} hint="All registered restaurants" icon={Store} tone="info" action={all}/>
        <Stat label="Active admins" value={data.active} hint="With restaurant access" icon={UserCheck} tone="good" action={()=>go("administrators",{access:"active"})}/>
        <Stat label="Accepting orders" value={data.enabled} hint="Customer ordering enabled" icon={ShoppingBag} tone="purple" action={()=>go("restaurants",{ordering:"open"})}/>
        <Stat label="Ordering paused" value={data.total-data.enabled} hint="Customer ordering disabled" icon={CirclePause} tone="warn" action={()=>go("restaurants",{ordering:"paused"})}/>
      </section>
      {data.total===0 ? <div className="surface"><Empty title="No restaurants yet" text="Add your first restaurant to get started.">
        <Button className="primary" icon={Plus} onClick={add}>Add restaurant</Button>
      </Empty></div> :
      <div className="dashboard">
        {data.coverage ? <Trend data={data}/> : <Accounts data={data} go={go}/>}
        <Donut data={data} go={go}/>
        <section className={"surface recent"+(!data.coverage?" full":"")}>
          <div className="between"><h2>{data.coverage ? "Recently added" : "Restaurants"}</h2>
            <button onClick={all} className="link">View all restaurants <ArrowRight size={15}/></button>
          </div>
          <Records rows={data.recent} open={open} compact/>
        </section>
        {!!data.coverage && <Accounts data={data} go={go}/>}
      </div>}
    </>}
  </>;
}
