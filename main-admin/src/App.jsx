import { useEffect, useState } from "react";
import { api, client, problem } from "./api.js";
import { Brand, Button, ErrorBox } from "./ui.jsx";
import Login from "./Login.jsx";
import Layout from "./Layout.jsx";
import Dashboard from "./Dashboard.jsx";
import Directory from "./Directory.jsx";
import { Details } from "./Panels.jsx";
import Editor from "./Editor.jsx";

function Workspace({user,logout,theme,toggle}) {
  const [route,navigate] = useState({page:"dashboard",params:{},id:0});
  const [panel,setPanel] = useState(null);
  const [version,refresh] = useState(0);
  const [toast,notify] = useState("");
  useEffect(()=>{
    if(!toast) return;
    const timer=setTimeout(()=>notify(""),4000);
    return ()=>clearTimeout(timer);
  },[toast,version]);
  function go(page,params={}){
    notify("");
    navigate(old=>({page,params,id:old.id+1}));
    window.scrollTo(0,0);
  }
  function open(mode,restaurant=null){ notify("");setPanel({mode,restaurant}); }
  function close(){ setPanel(null); }
  function saved(message){ close();notify(message);refresh(n=>n+1); }
  const page=route.page;
  return <Layout {...{user,page,go,open,logout,theme,toggle,toast}}>
    {page==="dashboard" ? <Dashboard {...{user,go,open,version}}/> :
      <Directory key={route.id} initial={route.params} admins={page==="administrators"} open={open} version={version}/>}
    {panel && (panel.mode==="details" ? <Details restaurant={panel.restaurant} open={open} close={close}/> :
      <Editor {...panel} close={close} saved={saved}/>)}
  </Layout>;
}

export default function App(){
  const [user,ready] = useState(null);
  const [message,tell] = useState("");
  const [checking,check] = useState(client.hasSession);
  const [error,fail] = useState("");
  const [attempt,retry] = useState(0);
  const [theme,choose] = useState(()=>localStorage.getItem("platform-theme")==="dark"?"dark":"light");
  useEffect(()=>{
    document.documentElement.dataset.theme=theme;
    localStorage.setItem("platform-theme",theme);
  },[theme]);
  function toggle(){ choose(theme==="light"?"dark":"light"); }
  function clear(reason=""){
    client.save(null);
    ready(null);
    check(false);
    tell(reason);
    fail("");
  }
  async function logout(){
    check(true);
    // The shared client captures the current token before its first await.
    const request=api("logout/",{method:"POST",signal:AbortSignal.timeout(10000)});
    client.save(null);
    try { await request; clear(); }
    catch { clear("Signed out on this device. Server sign-out could not be confirmed."); }
  }
  useEffect(()=>{
    const off=client.onExpired(clear);
    const denied=()=>clear("This account does not have platform access.");
    window.addEventListener("platform-denied",denied);
    const controller=new AbortController();
    if(client.hasSession()) {
      check(true);
      fail("");
      api("me/",{signal:controller.signal}).then(profile=>{
        if (controller.signal.aborted) return;
        if (profile?.role!=="platform") return denied();
        ready(profile);
        check(false);
      }).catch(err=>{
        if(controller.signal.aborted || !client.hasSession()) return;
        fail(problem(err));
        check(false);
      });
    }
    return ()=>{controller.abort();off();window.removeEventListener("platform-denied",denied);};
  },[attempt]);
  if(checking || error) return <main className="surface session"><Brand/>
    {error ? <><ErrorBox error={error} retry={()=>retry(n=>n+1)}/><Button onClick={logout}>Sign out</Button></> :
      <p role="status">{user?"Signing out…":"Checking your session…"}</p>}
  </main>;
  if(!user) return <Login {...{ready,message,theme,toggle}}/>;
  return <Workspace {...{user,logout,theme,toggle}}/>;
}
