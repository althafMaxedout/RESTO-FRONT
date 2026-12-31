// Run against the developer's existing local Vite process. Intercept every API
// request in this fresh browser context before it can reach a live database.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { chromium } from "playwright-core";

const secret = randomUUID();
const root = resolve("../../Restaurat_project");
const python = resolve(root,process.platform==="win32"?".venv/Scripts/python.exe":".venv/bin/python");
const backend = spawn(python,["-B","-u","-m","restaurant.tests.platform_browser"],{
  cwd:root,env:{...process.env,PLATFORM_TEST_SECRET:secret},windowsHide:true,stdio:["pipe","pipe","inherit"]
});
const waiting = new Map();
backend.on("exit",code=>{if(code)console.error("Django test process stopped",code);});
let id=0;
createInterface({input:backend.stdout}).on("line",line=>{
  const response=JSON.parse(line);
  waiting.get(response.id)?.(response);
  waiting.delete(response.id);
});
function send(method,url,data="",auth=""){
  const item={method,url,data,auth,id:++id};
  return new Promise((done,reject)=>{
    const timer=setTimeout(()=>reject(new Error("No response from Django test client")),120000);
    waiting.set(item.id,response=>{ clearTimeout(timer);done(response); });
    backend.stdin.write(JSON.stringify(item)+"\n");
  });
}
const browser = await chromium.launch({channel:"chrome",headless:true});
const context=await browser.newContext({serviceWorkers:"block",viewport:{width:1440,height:900}});
const page=await context.newPage();
page.setDefaultTimeout(15000);
const failures=[];
page.on("pageerror",e=>failures.push(e.message));
let posts=0;
const base="/api/main-admin/";
await context.route("**/api/**",async route=>{
  const req=route.request();
  const {pathname,search}=new URL(req.url());
  if(!pathname.startsWith(base)) return route.abort();
  if(req.method()==="POST" && pathname===base+"restaurants/") posts++;
  const {body,status}=await send(req.method(),pathname+search,req.postData(),req.headers().authorization);
  await route.fulfill({status,body,contentType:"application/json"});
});
const button=name=>page.getByRole("button",{name,exact:true}).first();
const click=async name=>button(name).click();
const fill=(name,value)=>page.locator('[name="'+name+'"]').fill(value);
const heading=name=>page.getByRole("heading",{name,exact:true}).first().waitFor();
const text=value=>page.getByText(value,{exact:true}).first().waitFor();
const size=(width,height)=>page.setViewportSize({width,height});
async function shot(file){
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(290);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,file+" overflow");
  await page.screenshot({path:"screenshots/"+file+".png",animations:"disabled"});
}
async function login(password){
  await fill("username","platform");
  await fill("password",password);
  await click("Sign in");
}
async function navigate(name) {
  if(await button("Open navigation").isVisible()) await click("Open navigation");
  await click(name);
}
try {
  await mkdir("screenshots",{recursive:true});
  assert.equal((await send("GET",base+"overview/")).status,401);
  console.log("Isolated database ready");
  await page.goto("http://127.0.0.1:5176/");
  await heading("Welcome back");
  await shot("login");
  await size(360,760);
  await shot("login-mobile");
  await click("Sign in");
  await text("Enter your username.");
  await login(randomUUID());
  await page.getByRole("alert").waitFor();
  await login(secret);
  await heading("No restaurants yet");
  await click("Add restaurant");
  await click("Continue");
  await text("This field is required.");
  await fill("name","Oak & Olive");
  await fill("address","4 Garden Street");
  await click("Continue");
  await fill("latitude","99");
  await fill("longitude","76.5");
  await fill("radius_m","50");
  await click("Continue");
  await page.getByText(/Use a number/).waitFor();
  await fill("latitude","10.3");
  await click("Continue");
  await fill("owner_first_name","Asha");
  await fill("owner_last_name","Rao");
  await fill("owner_email","asha@example.org");
  await fill("owner_password",secret);
  await fill("confirm_password","different");
  await click("Continue");
  await text("The passwords do not match.");
  await fill("confirm_password",secret);
  await click("Continue");
  await heading("Review & create");
  await click("Back");
  await click("Continue");
  assert.equal(posts,0);
  assert.equal(await page.locator("dialog").innerText().then(t=>t.includes(secret)),false);
  await shot("review-mobile");
  await click("Create restaurant");
  await text("Restaurant and administrator created.");
  assert.equal(posts,1);
  await heading("Restaurant growth");
  console.log("Login, empty state and onboarding passed");
  // These test-only inputs are created via real provisioning, with the actual log date.
  const token=await page.evaluate(()=>sessionStorage.getItem("restaurant-platform-token"));
  const auth="Token "+token;
  const names=["Cedar Kitchen","Juniper Cafe","River House","Lemon Leaf","The Table","Garden Grill","Olive Bistro","Mint & Co","Saffron","Terrace Cafe","Fig & Thyme"];
  const owners=["Dev Patel","Anya Thomas","Maya Shah","Sana Khan","Omar Ali","Ruth John","Leena Roy","Sam Nair","Amal Raj","Jo Lee","Meera Das"];
  for (const [i,name] of names.entries()){
    const [first,last]=owners[i].split(" ");
    const record={name,address:(i+1)+" Market Street",latitude:"10",longitude:"76",radius_m:100,accepting_orders:i%4!==0,
      owner_first_name:first,owner_last_name:last,owner_email:first.toLowerCase()+"@example.org",owner_password:secret,confirm_password:secret};
    const result=await send("POST",base+"restaurants/",JSON.stringify(record),auth);
    assert.equal(result.status,201);
    if(i%5===0) assert.equal((await send("PATCH",base+"owners/"+JSON.parse(result.body).owner.id+"/",'{"is_active":false}',auth)).status,200);
  }
  await page.reload();
  await heading("Restaurant growth");
  await page.locator(".toast").waitFor({state:"hidden"});
  assert.deepEqual(await page.locator(".stat strong").allTextContents(),["12","9","9","3"]);
  for(const [w,h] of [[1920,1080],[1440,900],[1366,768],[1280,720],[1024,768],[768,1024],[390,844],[360,740]]){
    await size(w,h);
    await shot("dashboard-"+w);
  }
  await size(1440,900);
  await click("Collapse sidebar");
  await click("Use dark theme");
  await page.getByLabel("Registration period").selectOption("7d");
  await page.locator(".plot button").last().focus();
  await shot("dashboard-dark");
  await page.reload();
  await heading("Restaurant growth");
  assert.equal(await page.locator("html").getAttribute("data-theme"),"dark");
  await click("Collapse sidebar");
  await click("Expand sidebar");
  await navigate("Restaurants");
  await text("Page 1 of 2");
  await shot("directory-dark");
  await click("Use light theme");
  await click("Next page");
  await text("Page 2 of 2");
  await click("Previous page");
  await text("Page 1 of 2");
  await page.getByLabel("Admin access",{exact:true}).selectOption("disabled");
  await text("1–3 of 3");
  await click("Reset");
  await text("Page 1 of 2");
  await shot("restaurants");
  const download=page.waitForEvent("download");
  await click("Export CSV");
  const file=await download;
  assert.equal(await file.failure(),null);
  const search=page.getByLabel("Search the directory");
  await search.fill("No such restaurant");
  await heading("No matching results");
  await search.fill("asha@example");
  await text("1–1 of 1");
  await click("View details for Oak & Olive");
  await heading("Restaurant details");
  await shot("details");
  await click("Edit restaurant");
  await fill("contact_phone","12345678");
  await click("Cancel");
  await heading("Discard changes?");
  await page.getByRole("dialog",{name:"Discard changes?"}).getByText("Cancel").click();
  await click("Save changes");
  await text("Restaurant changes saved.");
  await text("12345678");
  await click("Edit Oak & Olive");
  await page.getByRole("switch").click();
  await click("Save changes");
  await click("Pause ordering");
  await page.locator("td .badge.warn").waitFor();
  await click("Manage owner access for Oak & Olive");
  await page.getByRole("switch").click();
  await click("Save changes");
  await click("Disable access");
  await text("Administrator account updated.");
  await page.locator("td .badge.bad").waitFor();
  await page.locator("td .badge.warn").waitFor();
  await click("Manage owner access for Oak & Olive");
  await page.getByRole("switch").click();
  await fill("email","asha.rao@example.org");
  await click("Save changes");
  await page.getByRole("dialog",{name:"Update administrator sign-in?"}).getByText("Save changes").click();
  await heading("No matching results");
  await search.fill("Asha Rao");
  await text("asha.rao@example.org");
  await page.locator("td .badge.good").waitFor();
  await page.locator("td .badge.warn").waitFor();
  console.log("Dashboard, directory and account controls passed");
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog",{name:"Find a restaurant"}).getByRole("searchbox").fill("Oak");
  await page.locator(".result").first().click();
  await heading("Restaurant details");
  await click("Close panel");
  await size(390,844);
  await navigate("Administrators");
  await heading("Restaurant administrators");
  await text("Page 1 of 2");
  await shot("admins-mobile");
  await navigate("Restaurants");
  await text("Page 1 of 2");
  await shot("restaurants-mobile");
  await page.getByLabel("Ordering status",{exact:true}).selectOption("paused");
  await text("1–4 of 4");
  await click("Reset");
  await click("Add restaurant");
  await fill("name","Olive");
  await size(1366,768);
  await shot("onboarding");
  await click("Cancel");
  await click("Discard");
  await click("Sign out");
  await heading("Welcome back");
  assert.equal((await send("GET",base+"overview/","",auth)).status,401);
  await login(secret);
  await heading("Dashboard");
  const nextToken=await page.evaluate(()=>sessionStorage.getItem("restaurant-platform-token"));
  await send("POST",base+"logout/","","Token "+nextToken);
  await page.reload();
  await heading("Welcome back");
  await text("Your session ended. Sign in again.");
  assert.deepEqual(failures,[]);
  console.log("Search, mobile navigation, sign-out and session expiry passed");
} catch(err){
  console.error("Browser page errors",failures);
  throw err;
} finally {
  await browser.close();
  backend.stdin.end();
}
