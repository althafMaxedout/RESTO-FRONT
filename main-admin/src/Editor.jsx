import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { api, problem } from "./api.js";
import { Button, Confirm, ErrorBox } from "./ui.jsx";
import { Drawer, Review, Stepper } from "./Panels.jsx";
import Fields from "./Fields.jsx";
import { backendField, initialForm, payloadFor, steps, titles, validate } from "./forms.js";

export default function Editor({mode,restaurant,close,saved}) {
  const create=mode==="create";
  const owner=mode==="owner";
  const [initial] = useState(()=>initialForm(mode,restaurant));
  const [values,set] = useState(initial);
  const [errors,show] = useState({});
  const [error,fail] = useState("");
  const [step,jump] = useState(0);
  const [busy,wait] = useState(false);
  const [question,ask] = useState(null);
  const body=useRef(null);
  const locked=useRef(false);
  const dirty=Object.keys(initial).some(key=>initial[key]!==values[key]);
  const title=create?"Add restaurant":owner?"Manage owner access":"Edit restaurant";
  const next=create && step<3;
  useEffect(()=>{
    if(!dirty) return;
    function warn(event){event.preventDefault();event.returnValue=true;}
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty]);
  useEffect(()=>{body.current.scrollTop=0;body.current.focus();},[step]);
  useEffect(()=>{
    if(error) body.current.scrollTop=0;
    const invalid=body.current.querySelector('[aria-invalid=true]');
    if(invalid) invalid.focus();
  },[errors,error]);
  function changeStep(n){ jump(n);show({});fail(""); }
  function update(key,value) {
    set(old=>({...old,[key]:value}));
    show(old=>({...old,[key]:""}));
    fail("");
  }
  function dismiss(){
    if(locked.current) return;
    if(!dirty) return close();
    ask({title:"Discard changes?",detail:"Your unsaved information will be lost.",action:"Discard",danger:true,accept:close});
  }
  async function save(payload){
    if(locked.current) return;
    locked.current=true;
    ask(null);
    wait(true);
    try {
      const url=create?"restaurants/":owner?"owners/"+restaurant.owner.id+"/":"restaurants/"+restaurant.id+"/";
      await api(url,{method:create?"POST":"PATCH",payload});
      saved(create?"Restaurant and administrator created.":owner?"Administrator account updated.":"Restaurant changes saved.");
    } catch(err) {
      const message=problem(err);
      const field=backendField(message,Object.keys(initial)) || (err.status===409 && owner?"email":"");
      if(field){
        if(create) jump(steps.findIndex(keys=>keys.includes(field)));
        show({[field]:message.split(" · ").slice(1).join(" ") || message});
      } else fail(message);
    } finally { locked.current=false;wait(false); }
  }
  function submit(event){
    event.preventDefault();
    if(locked.current || question) return;
    const issues=validate(values,next?steps[step]:Object.keys(initial));
    show(issues);
    if(Object.keys(issues).length) return;
    if(next) return changeStep(step+1);
    const payload=payloadFor(mode,values,initial);
    const accept=()=>save(payload);
    if(owner && ("is_active" in payload || payload.password || payload.email)){
      const disabling=payload.is_active===false;
      ask({title:disabling?"Disable administrator access?":"Update administrator sign-in?",
        detail:(disabling?"This administrator will lose access. ":"The administrator will need to sign in with the saved credentials. ")+
          "Any current admin session will end. Customer ordering stays unchanged.",
        action:disabling?"Disable access":"Save changes",danger:disabling,accept});
    } else if(!create && "accepting_orders" in payload){
      ask({title:payload.accepting_orders?"Resume customer ordering?":"Pause customer ordering?",
        detail:payload.accepting_orders?"Customers can place orders during available hours.":"Customers will be unable to place new orders. Administrator access stays unchanged.",
        action:payload.accepting_orders?"Resume ordering":"Pause ordering",danger:!payload.accepting_orders,accept});
    } else accept();
  }
  return <>
    <Drawer title={title} close={dismiss} busy={busy}>
      <form noValidate onSubmit={submit}>
        {create && <Stepper step={step} back={changeStep}/>}
        <div className="drawer-body" tabIndex={-1} ref={body}>
          {create && <div className="step-title"><small>Step {step+1} of 4</small><h2>{titles[step]}</h2></div>}
          {error && <ErrorBox error={error}/>}
          <fieldset disabled={busy} className="fields">
            {create && step===3 ? <Review values={values} back={changeStep}/> :
              <Fields {...{mode,step,restaurant,values,update,errors}}/>}
          </fieldset>
        </div>
        <div className="drawer-foot row">
          {create && step>0 ? <Button icon={ArrowLeft} disabled={busy} onClick={()=>changeStep(step-1)}>Back</Button>
            : <Button disabled={busy} onClick={dismiss}>Cancel</Button>}
          <Button type="submit" className="primary" busy={busy} disabled={!create && !dirty}>
            {busy?"Saving…":next?<>Continue <ArrowRight size={16}/></>:create?"Create restaurant":"Save changes"}
          </Button>
        </div>
      </form>
    </Drawer>
    {question && <Confirm {...question} cancel={()=>ask(null)}/>}
  </>;
}
