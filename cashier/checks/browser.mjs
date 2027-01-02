// Offline browser contract tests. All requests, including payments, terminate in this test.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { readFileSync, existsSync } from "node:fs";
import { resolve, join, sep } from "node:path";

const dist = resolve("dist");
const tunnelOrigin = "https://cashier-check.inc1.devtunnels.ms";
// A temporary, non-incognito profile lets Chrome evaluate installation on a secure
// loopback origin. Requests are intercepted, including the service worker script.
const context = await chromium.launchPersistentContext("", { channel: "chrome", headless: true, serviceWorkers:"allow" });
const shop = { id: 4, name: "Market Café", time_zone: "Asia/Kolkata", currency: "INR", payment_methods: ["cash","upi","card"],
  max_quantity: 99, cash: true, upi: true, card: true, split_payments: true, partial_payments: true };
const user = { id: 1, role: "cashier", username: "Test operator" };
const now = new Date().toISOString();
const tables = [1,2,3].map(number => ({ number, id: number, capacity: 2, state: "available", active: true, floor: "Terrace",
  seats: [1,2].map(n => ({ number:n, id:number*10+n, occupied_since:now,
    outstanding: n===1 ? "125.00" : "0.00", open_order_id:n===1 ? number : null })) }));
const orders = tables.map(({ number }) => ({ id:number, table:number, service_table:number, seat_number:1,
  opened_at:now, status:"open", collected:"0.00", total:"125.00", outstanding:"125.00", events:[], payments:[],
  rounds:[{ id:number, created_at:now, status:number===3?"submitted":"served",
    items:[{ id:1, name:"Coffee", quantity:1, unit_price:"125.00", line_total:"125.00", addons:[], settled_quantity:0 }] }] }));
const cashPayment = {id:101, method:"cash", amount:"75.00", collection:201, operator:user.username, at:now,
  received:"80.00", change:"5.00", tender_amount:"75.00"};
const refundQuote = {amount:"125.00",currency:"INR",methods:[{method:"cash",amount:"75.00"},{method:"upi",amount:"50.00"}]};
const paidBill = {...orders[0],id:101,status:"paid",closed_at:now,paid_amount:"125.00",refund_quote:refundQuote,
  payments:[cashPayment,{id:102,method:"upi",amount:"50.00",collection:202,operator:user.username,at:now,reference:"UPI-9001"}]};
const partPaidBill = {...orders[1],id:102,payment_status:"partial",collected:"75.00",outstanding:"50.00",payments:[cashPayment]};
const cancelledBill = {...orders[2],id:103,status:"cancelled",closed_at:now,total:"0.00",outstanding:"0.00",
  rounds:orders[2].rounds.map(round => ({...round,status:"cancelled"}))};
const closedBillsPath = url => url.pathname === "/api/orders/" && url.searchParams.get("history") === "all";
const errors = [];
let sends = 0;
let offline = false;
let tablesEnabled = true, menuEnabled = false, itemsEnabled = false;
let tableReads = 0, added = 0;
let orderEvents = [];
await context.route("**/*", async route => {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname;
  if (url.origin !== "http://localhost:5175" && url.origin !== tunnelOrigin) return route.abort();
  if (!path.startsWith("/api/")) {
    const file = resolve(dist, "." + (path === "/" ? "/index.html" : path));
    if (!file.startsWith(dist+sep) || !existsSync(file)) return route.fulfill({status:404});
    return route.fulfill({path:file});
  }
  // Intercepted responses can otherwise make the register look online during the disconnect test.
  if (offline) return route.abort("internetdisconnected");
  const json = body => route.fulfill({json: body});
  if (url.origin === tunnelOrigin) {
    const cookie = await request.headerValue("cookie");
    if (!cookie?.includes("test-tunnel-session=authorized")) return route.fulfill({status:401,body:""});
    if (path === "/api/auth/login/") {
      assert.equal(request.method(),"POST");
      assert.equal(await request.headerValue("authorization"),null);
      return json({token:"test-cashier-token"});
    }
    assert.equal(await request.headerValue("authorization"),"Token test-cashier-token");
  }
  const list = results => json({count:results.length,next:null,previous:null,results});
  if (path === "/api/me/") return json({user,restaurant:shop});
  if (path === "/api/register/") return json({restaurant:shop,permissions:{collect:true,cancel:true,reprint:true,transfer:tablesEnabled,
    view_tables:tablesEnabled,add_products:menuEnabled,add_items:itemsEnabled,refund:true},
    totals:{ cash:"0.00",upi:"0.00",card:"0.00" },after:orderEvents.at(-1)?.id ?? 0});
  if (path === "/api/events/") {
    const after = Number(url.searchParams.get("after"));
    return json({results:orderEvents.filter(event => event.id > after),next_after:orderEvents.at(-1)?.id ?? after,has_more:false});
  }
  if (path === "/api/tables/") {tableReads++; return list(tables);}
  if (path === "/api/products/") return list([]);
  if (path === "/api/payments/") return list([]);
  if (path === "/api/orders/3/items/") {
    if(request.method()==="GET") return json([{id:1,name:"Tea",category:"Hot",price:"15.00",variants:[],groups:[]}]);
    const payload=request.postDataJSON();
    assert.equal(payload.last_round,3);
    assert.equal(payload.items[0].expected_price,"15.00");
    assert.equal(payload.items[0].quantity,2);
    added++;
    return route.fulfill({status:204});
  }
  if (path === "/api/orders/101/") return json(paidBill);
  if (path === "/api/orders/102/") return json(partPaidBill);
  if (path === "/api/orders/103/") return json(cancelledBill);
  if (path === "/api/orders/") {
    const history = url.searchParams.get("history");
    if (history === "all") return list([paidBill, cancelledBill, partPaidBill]);
    if (history === "cancelled") return list(url.searchParams.has("method") ? [] : [cancelledBill]);
    if (history === "paid") return list([paidBill]);
    if (history === "partial") return list([partPaidBill]);
    if (history === "refunded") return list([]);
  }
  if (path === "/api/orders/") return list(orders);
  if (path === "/api/orders/1/receipt/") return json({bill:orders[0],details:{...shop, zone:shop.time_zone, cashier:user.username}, issued:now});
  if (path === "/api/collections/") {
    sends++;
    const payload=request.postDataJSON();
    assert.equal(payload.payments[0].cash_received,"200.00");
    assert.equal(payload.payments[0].amount,"125.00");
    return route.abort("connectionreset");
  }
  if (path.startsWith("/api/collections/")) return json({state: request.method()==="GET" ? "unknown":"stopped"});
  return route.fulfill({status:404});
});
try {
  for (const [width,height] of [[1366,768],[1920,1080],[1024,768],[768,1024],[390,844]]) {
    const page = await context.newPage();
    page.setDefaultTimeout(5500);
    page.on("pageerror",e=>errors.push(e.message));
    await page.setViewportSize({width,height});
    await page.addInitScript(()=>sessionStorage.setItem("restaurant-cashier-token","offline-fixture"));
    await page.goto("http://localhost:5175/");
    const mobile = width < 950;
    const waitForBilling = () => page.locator(mobile ? ".mobile-bills:not(.mobile-bills-loading)" :
      ".workspace-pos:not(.empty-billing) .detail .bill-lines").waitFor();
    const btn = name => page.getByRole("button",{name,exact:true});
    const openAccount = () => btn("Cashier account").click();
    const refresh = async () => {
      if (mobile) await openAccount();
      await Promise.all([page.waitForResponse(r => r.url().endsWith("/api/register/")), btn("Refresh").click()]);
    };
    await waitForBilling();
    if (width === 1366 || width === 390) {
      await page.evaluate(() => document.fonts.ready);
      const layout = () => page.locator(".pos-header,.workspace-pos > .box:visible,.workspace-pos > .mobile-bills:visible")
        .evaluateAll(elements => elements.map(element => {
          const {x, y, width, height} = element.getBoundingClientRect();
          return {x, y, width, height};
        }));
      const billingLayout = await layout();
      assert.equal(billingLayout.length,mobile ? 2 : 4);

      const profileResponse = Promise.withResolvers();
      const registerResponse = Promise.withResolvers();
      await page.route("**/api/me/", async route => {
        await profileResponse.promise;
        return route.fallback();
      });
      await page.route("**/api/register/", async route => {
        await registerResponse.promise;
        return route.fallback();
      });
      await page.reload();
      await page.getByRole("status",{name:"Checking your session"}).waitFor();
      assert.equal(await page.locator(".staff-login").count(),0);
      const loadingPanels = page.locator(mobile ? ".mobile-bills-loading" : ".empty-billing");
      assert.equal(await loadingPanels.locator(".box:visible").count(),3);
      assert.equal(await loadingPanels.innerText(),"");
      assert.equal(await loadingPanels.locator("button,input").count(),0);
      if (mobile) await loadingPanels.locator(".collect-now.loading-field").waitFor();
      else {
        await loadingPanels.locator(".detail .line .loading-line").first().waitFor();
        await loadingPanels.locator(".queue .loading-search").waitFor();
        assert.equal(await loadingPanels.locator(".keys .loading-field:visible").count(),12);
      }
      assert.deepEqual(await layout(),billingLayout);
      profileResponse.resolve();
      await page.getByRole("status",{name:"Loading register"}).waitFor();
      assert.deepEqual(await layout(),billingLayout);
      assert.equal(await page.getByText("Loading register…",{exact:true}).count(),0);

      const emptyHistory = Promise.withResolvers();
      const warmedHistory = page.waitForRequest(request => closedBillsPath(new URL(request.url())));
      await page.route(closedBillsPath, async route => {
        await emptyHistory.promise;
        return route.fulfill({json:{count:0,results:[],previous:null,next:null}});
      });
      registerResponse.resolve();
      await waitForBilling();
      assert.deepEqual(await layout(),billingLayout);
      await warmedHistory;
      try {
        await btn("History").click();
        const results = page.getByRole("region",{name:"Bill results"});
        await results.locator(".history-placeholder").first().waitFor();
        assert.equal(await results.locator(".history-placeholder").count(),2);
        assert.equal(await results.locator("button.history-row").count(),0);
        assert.equal(await results.getAttribute("aria-busy"),"true");
      } finally {
        emptyHistory.resolve();
      }
      await page.getByText("No matching bills",{exact:true}).waitFor();
      assert.equal(await page.locator(".history-placeholder").count(),2);
      await btn("Billing").click();
      await page.unroute(closedBillsPath);
      await page.unroute("**/api/me/");
      await page.unroute("**/api/register/");
      assert.equal(await page.locator(".staff-login,.empty-billing,.mobile-bills-loading").count(),0);
    }
    assert.equal(await page.locator(".operator img,.operator b").count(),0);
    if (width === 1366 || width === 390) {
      const gestures = await page.evaluate(() => {
        const title = document.querySelector(".brand strong");
        const eventOptions = {bubbles:true,cancelable:true};
        const prevented = event => !title.dispatchEvent(event);
        const touchMove = count => Object.assign(new Event("touchmove",eventOptions),{touches:Array(count)});
        return {
          selection:getComputedStyle(title).userSelect,
          viewport:document.querySelector('meta[name="viewport"]').content,
          textSelection:prevented(new Event("selectstart",eventOptions)),
          zoomKey:prevented(new KeyboardEvent("keydown",{...eventOptions,ctrlKey:true,key:"+"})),
          zoomWheel:prevented(new WheelEvent("wheel",{...eventOptions,ctrlKey:true,deltaY:100})),
          scroll:prevented(new WheelEvent("wheel",{...eventOptions,deltaY:100})),
          pinch:prevented(touchMove(2)),
          swipe:prevented(touchMove(1)),
        };
      });
      assert.equal(gestures.selection,"none");
      assert.match(gestures.viewport,/maximum-scale=1.*user-scalable=no/);
      assert(gestures.textSelection && gestures.zoomKey && gestures.zoomWheel && gestures.pinch);
      assert(!gestures.scroll && !gestures.swipe);
    }
    assert.equal(await page.locator(".rail button[aria-current=page]").innerText(),"Billing");
    const rail = page.locator(".rail");
    const headerActions = async () => rail.locator('button[aria-label="History"] ~ button').allTextContents();
    const fullscreenEnabled = await page.evaluate(() => document.fullscreenEnabled);
    const screenLabels = fullscreenEnabled ? ["Full screen"] : [];
    assert.deepEqual(await headerActions(),mobile ? [] : ["Refresh","Notifications",...screenLabels]);
    await openAccount();
    const account = page.getByRole("dialog");
    for (const name of ["Refresh", ...screenLabels]) {
      assert.equal(await account.getByRole("button",{name,exact:true}).count(),mobile ? 1 : 0);
    }
    const appearancePopup = page.getByRole("dialog",{name:"Theme & colors"});
    await account.getByRole("button",{name:"Theme & colors",exact:true}).waitFor();
    assert.equal(await account.getByRole("button",{name:"Classic",exact:true}).count(),0);
    assert.equal(await account.getByLabel("Input fields",{exact:true}).count(),0);
    await btn("Close").click();
    const openAppearance = async () => {
      await openAccount();
      await account.getByRole("button",{name:"Theme & colors",exact:true}).click();
      await appearancePopup.waitFor();
      assert.equal(await page.getByRole("dialog").count(),1);
    };
    const paletteColors = () => page.locator(".register").evaluate((el, compact) => {
      const panel = el.querySelector(compact ? ".rail" : ".pos-header");
      const activeTab = el.querySelector(".rail button[aria-current]");
      return [el, panel, activeTab].map(element => getComputedStyle(element).backgroundColor);
    }, mobile);
    const previewColors = name => btn(name).evaluate(el =>
      [".theme-preview",".preview-panel",".preview-action"]
        .map(selector => getComputedStyle(el.querySelector(selector)).backgroundColor));
    if (width === 1366) {
      await openAppearance();
      const backgrounds = new Set();
      for (const name of ["Classic","Coastal","Cobalt","Orchid","Coffee","Ember"]) {
        await btn(name).click();
        assert.equal(await btn(name).getAttribute("aria-pressed"),"true");
        const colors = await paletteColors();
        assert.deepEqual(colors,await previewColors(name));
        backgrounds.add(colors[0]);
      }
      assert.equal(backgrounds.size,6);
      await btn("Classic").click();
      await btn("Close").click();
    }
    if (width === 390) {
      const classicColors = await paletteColors();
      await openAppearance();
      assert.deepEqual(classicColors,await previewColors("Classic"));
      await btn("Coastal").click();
      const lightTeal = await paletteColors();
      assert.notDeepEqual(lightTeal,classicColors);
      await btn("Use dark theme").click();
      const darkTeal = await paletteColors();
      assert.notDeepEqual(darkTeal,lightTeal);
      await page.reload();
      await waitForBilling();
      assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
      assert.deepEqual(await paletteColors(),darkTeal);
      await openAppearance();
      assert.equal(await btn("Coastal").getAttribute("aria-pressed"),"true");
      assert.deepEqual(darkTeal,await previewColors("Coastal"));
      await btn("Use light theme").click();
      assert.deepEqual(await paletteColors(),lightTeal);
      await btn("Classic").click();
      await btn("Close").click();
      assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
      assert.deepEqual(await paletteColors(),classicColors);
    }
    if (width === 1366 || width === 390) {
      await openAppearance();
      await btn("Coastal").click();
      const preset = await paletteColors();
      await appearancePopup.getByLabel("Page background",{exact:true}).fill("#103040");
      await appearancePopup.getByLabel("Panels",{exact:true}).fill("#d8f0e8");
      await appearancePopup.getByLabel("Input fields",{exact:true}).fill("#25213a");
      assert.deepEqual(await paletteColors(),["rgb(16, 48, 64)","rgb(216, 240, 232)",preset[2]]);
      assert.deepEqual(await previewColors("Coastal"),await paletteColors());
      const liveColors = await appearancePopup.locator(".appearance-sample").evaluate(el =>
        [el, el.querySelector(".sample-panels > div"), el.querySelector(".sample-field")]
          .map(element => getComputedStyle(element).backgroundColor));
      assert.deepEqual(liveColors,["rgb(16, 48, 64)","rgb(216, 240, 232)","rgb(37, 33, 58)"]);
      await btn("Close").click();
      await appearancePopup.waitFor({state:"hidden"});
      await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Cashier account");

      await btn("History").click();
      const fieldColors = await page.getByRole("searchbox",{name:"Bill number or food"}).evaluate(el => {
        const { backgroundColor, color } = getComputedStyle(el);
        return [backgroundColor,color];
      });
      assert.deepEqual(fieldColors,["rgb(37, 33, 58)","rgb(255, 255, 255)"]);

      await page.reload();
      await waitForBilling();
      assert.deepEqual(await paletteColors(),["rgb(16, 48, 64)","rgb(216, 240, 232)",preset[2]]);
      await openAppearance();
      assert.equal(await appearancePopup.getByLabel("Input fields",{exact:true}).inputValue(),"#25213a");
      await btn("Classic").click();
      assert.notEqual((await paletteColors())[0],"rgb(16, 48, 64)");
      await btn("Coastal").click();
      assert.equal(await appearancePopup.getByLabel("Input fields",{exact:true}).inputValue(),"#25213a");
      await btn("Reset colors").click();
      assert.deepEqual(await paletteColors(),preset);
      assert.equal(await btn("Reset colors").isDisabled(),true);
      await btn("Classic").click();
      await btn("Close").click();
    }
    if (mobile) {
      assert.equal(await page.locator(".ticket").count(),0);
      assert.deepEqual(await rail.getByRole("button").allTextContents(),["Billing","Orders","History"]);
      const mobileBills = page.getByRole("region",{name:"Open bills",exact:true});
      const fundingPath = url => url.pathname === "/api/orders/" && url.searchParams.get("status") === "open";
      const secondSeat = {...orders[1],id:4,table:1,seat_number:2,service_table:1,outstanding:"75.00"};
      await page.route(fundingPath, route => route.fulfill({json:{
        count:4,next:null,previous:null,results:[...orders,secondSeat],
      }}));
      await refresh();
      const tableOne = mobileBills.getByRole("region",{name:"Table 01",exact:true});
      const tableHeader = tableOne.locator(".mobile-table-heading");
      await tableHeader.getByText("200",{exact:false}).waitFor();
      const billSearch = mobileBills.getByRole("searchbox",{name:"Search table, seat or food"});
      await billSearch.fill("Coffee");
      assert.equal(await mobileBills.locator(".mobile-table-bill").count(),3);
      await billSearch.fill("seat 02");
      assert.equal(await mobileBills.locator(".mobile-table-bill").count(),1);
      await tableOne.getByRole("button",{name:/Seat 02.*Served/}).click();
      await tableOne.getByRole("list",{name:"Seat 02 items"}).getByText("Coffee",{exact:false}).waitFor();
      await mobileBills.getByRole("button",{name:/Collect .*75/}).click();
      await page.getByRole("region",{name:"Payment",exact:true}).waitFor();
      assert.equal(await page.getByLabel("Cash received",{exact:true}).inputValue(),"75.00");
      await btn("Back to open bills").click();
      assert.equal(await billSearch.inputValue(),"seat 02");
      assert.equal(await tableOne.getByRole("button",{name:/Seat 02.*Served/}).getAttribute("aria-pressed"),"true");
      await billSearch.fill("Table 03");
      await mobileBills.getByRole("button",{name:/Seat 01.*New/}).click();
      assert(await mobileBills.getByRole("button",{name:/Collect/}).isDisabled());
      await page.unroute(fundingPath);
      await billSearch.fill("");
      await refresh();
      await btn("Orders").click();
      await page.locator(".order-picker").click();
      await page.locator(".ticket").first().click();
      await page.locator(".order-picker").click();
    } else {
      assert.equal(await rail.getByRole("button",{name:"Orders",exact:true}).count(),0);
      assert.equal(await page.locator(".mobile-bills").count(),0);
    }
    await page.locator(".ticket").first().waitFor();
    assert.match(await page.locator(".ticket").first().innerText(),/Table 03/);
    assert.equal(await page.locator(".rail button[aria-label=Payments]").count(),0);
    if (width === 1366) {
      const selected = page.locator('.ticket[aria-pressed="true"]');
      const other = page.locator('.ticket[aria-pressed="false"]').first();
      const colors = ticket => ticket.evaluate(el => {
        const style = getComputedStyle(el);
        return [style.backgroundColor,style.color,getComputedStyle(el.querySelector("small")).color];
      });
      assert.equal(await page.locator(".ticket[title],.ticket [title]").count(),0);
      for (const theme of ["light","dark"]) {
        await page.mouse.move(0,0);
        const billing = rail.getByRole("button",{name:"Billing"});
        const activeTabColors = await billing.evaluate(el => {
          const {backgroundColor,color} = getComputedStyle(el);
          return [backgroundColor,color];
        });
        await billing.hover();
        assert.deepEqual(await billing.evaluate(el => {
          const {backgroundColor,color} = getComputedStyle(el);
          return [backgroundColor,color];
        }),activeTabColors,"The active Billing tab lost contrast in "+theme+" mode");

        await other.hover();
        const before = await colors(selected);
        await selected.hover();
        assert.deepEqual(await colors(selected),before,"Selected order lost contrast in "+theme+" mode");
        const normal = await colors(other);
        await other.hover();
        const hovered = await colors(other);
        assert.notEqual(hovered[0],normal[0]);
        assert.equal(hovered[1],normal[1]);
        await openAppearance();
        await btn(theme === "light" ? "Use dark theme" : "Use light theme").click();
        await btn("Close").click();
      }
    }
    const filters = page.getByLabel("Order filters");
    await filters.selectOption("Payable");
    assert.equal(await page.locator(".ticket").count(), 2);
    await filters.selectOption("All");
    const search = page.getByRole("searchbox",{name:"Search orders or food"});
    await search.fill("Coffee");
    assert.equal(await page.locator(".ticket").count(),3);
    await search.fill("Table 02");
    await search.press("Control+a");
    assert.deepEqual(await search.evaluate(input => [input.selectionStart,input.selectionEnd]),[0,8]);
    assert.equal(await page.locator(".ticket").count(),1);
    assert.match(await page.locator(".location small").innerText(),/#3/);
    await search.fill("");
    if (mobile) {
      await page.keyboard.press("Escape");
      await page.locator(".order-sheet").waitFor({state:"detached"});
      await page.locator(".order-count").click();
      await page.locator(".ticket").last().click();
      await page.locator(".collect-now").click();
      await page.locator(".payment-view").waitFor();
      assert.equal(await page.locator(".rail").isVisible(),false);
      await btn("Back to order").click();
      await page.locator(".detail").waitFor();
    }
    if (process.env.POS_CAPTURE && width === 1366) await page.screenshot({path:join(process.env.POS_CAPTURE,"dashboard.png")});
    if (width === 1366) {
      const registered = await page.evaluate(async () => {
        const ready = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null),4000))]);
        return !!ready?.active;
      });
      assert(registered, "The service worker did not install");
      console.log("Service worker active", registered);
      const cdp = await context.newCDPSession(page);
      console.log("Installability", JSON.stringify(await cdp.send("Page.getInstallabilityErrors")));
      const keys = await page.evaluate(async () => {
        const names = await caches.keys();
        const assets = await Promise.all(names.map(async n => (await (await caches.open(n)).keys()).map(r => new URL(r.url).pathname)));
        return assets.flat();
      });
      assert(keys.includes("/index.html") && !keys.some(k => k.startsWith("/api/")));
      console.log("Cached shell entries",keys.length);
    }
    const fit = async () => assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll(".pos-content,.box,.checkout-body,.register,.desk,.pos-header")].filter(x=>x.clientWidth && x.scrollWidth>x.clientWidth+2).map(x=>x.className)),[]);
    await fit();
    if (width===1366) {
      const click = name => page.getByRole("button",{name,exact:true}).first().click();
      await openAccount();
      assert.equal(await btn("Add products").count(),0);
      await btn("Close").click();
      const reads = tableReads;
      tablesEnabled=false; itemsEnabled=true;
      await refresh();
      await page.locator("button[aria-label='Tables & seats']").waitFor({state:"detached"});
      await page.keyboard.press("F2");
      await click("Add items");
      await page.locator(".bill-menu button").first().click();
      await click("Increase quantity");
      await page.getByText(/Add to round/).click();
      await page.getByText(/Confirm round/).click();
      await page.getByText(/Items added to bill/).waitFor();
      assert.equal(added,1);
      assert.equal(tableReads,reads);
      menuEnabled=true; itemsEnabled=false;
      await refresh();
      assert.deepEqual(await headerActions(),["Refresh","Notifications",...screenLabels]);
      await openAccount();
      assert.equal(await account.getByRole("button",{name:/^Notifications/}).count(),0);
      await click("Add products");
      await page.getByText("No menu products yet.").waitFor();
      await btn("Billing").click();
      const catalogPath = url => url.pathname === "/api/products/";
      const catalogResponse = Promise.withResolvers();
      await page.route(catalogPath, async route => {
        await catalogResponse.promise;
        return route.fallback();
      });
      await openAccount();
      await click("Add products");
      await page.getByText("No menu products yet.").waitFor();
      const catalogUpdate = page.waitForResponse(response => catalogPath(new URL(response.url())));
      catalogResponse.resolve();
      await catalogUpdate;
      await page.unroute(catalogPath);
      await click("Add product");
      await page.getByLabel("Product name").waitFor();
      await click("Close");
      tablesEnabled=true; menuEnabled=false;
      await refresh();
      await page.locator("button[aria-label='Tables & seats']").waitFor();
      assert.equal(await btn("Add products").count(),0);
    }
    if (width === 1366 || width === 390) {
      await btn("History").click();
      await page.getByRole("heading",{name:"Bill history",exact:true}).waitFor();
      const loaded = () => page.locator('.history-list[aria-busy=false]').waitFor();
      const controls = () => page.locator(".history-tools input,.history-tools button")
        .evaluateAll(elements => elements.map(el => {
          const { x,y,width,height } = el.getBoundingClientRect();
          return [x,y,width,height];
        }));
      await loaded();
      await btn("Billing").click();
      const historyResponse = Promise.withResolvers();
      await page.route(closedBillsPath, async route => {
        await historyResponse.promise;
        return route.fallback();
      });
      await btn("History").click();
      await page.locator("button.history-row").getByText("Bill #101",{exact:true}).waitFor();
      assert.equal(await page.locator(".history-placeholder").count(),0);
      await page.locator('.history-list[aria-busy=true]').waitFor();
      historyResponse.resolve();
      await loaded();
      await page.unroute(closedBillsPath);
      const foodSearch = page.getByRole("searchbox",{name:"Bill number or food"});
      const foodRequest = page.waitForRequest(request => {
        const url = new URL(request.url());
        return closedBillsPath(url) && url.searchParams.get("search") === "Coffee";
      });
      await foodSearch.fill("Coffee");
      await btn("Search").click();
      await foodRequest;
      await loaded();
      await btn("Clear search").click();
      await loaded();
      const initialControls = await controls();
      await btn("Filters").click();
      const fields = page.locator("#history-filters");
      await fields.locator('[name=table]').fill("2");
      await fields.locator('[name=seat]').fill("1");
      await btn("Status, All statuses").click();
      await page.getByRole("option",{name:"Cancelled"}).click();
      await btn("Method, Any").click();
      await page.getByRole("option",{name:"Card"}).click();
      await btn("From, Any date").click();
      await btn("Previous month").click();
      await btn("Next month").click();
      await btn("Today").click();
      await btn("To, Any date").click();
      await page.keyboard.press("Escape");
      await fields.waitFor();
      await fit();
      const applied = page.waitForRequest(request => {
        const {pathname, searchParams} = new URL(request.url());
        return pathname === "/api/orders/" && searchParams.get("history") === "cancelled";
      });
      await btn("Apply filters").click();
      const { searchParams } = new URL((await applied).url());
      const start = new Date().toLocaleDateString("sv-SE",{timeZone:shop.time_zone});
      assert.deepEqual(Object.fromEntries(searchParams),{page:"1",history:"cancelled",table:"2",seat:"1",method:"card",start});
      assert.equal(await fields.isVisible(),false);
      await loaded();
      assert.deepEqual(await controls(),initialControls);
      await btn("Clear search").click();
      await btn("Filters").click();
      assert.equal(await fields.locator('[name=table]').inputValue(),"");
      await btn("Status, All statuses").waitFor();
      await btn("Reset").click();
      await loaded();
      assert.deepEqual(await controls(),initialControls);
      const billRows = page.locator("button.history-row");
      assert.equal(await billRows.count(),3);
      await billRows.getByText("Bill #103",{exact:true}).waitFor();
      await billRows.getByText("Cash + UPI",{exact:true}).waitFor();
      await billRows.first().click();
      const billDetails = page.getByRole(mobile ? "dialog" : "region",{name:"Bill details",exact:true});
      if (!mobile) {
        assert.equal(await page.getByRole("dialog",{name:"Bill details"}).count(),0);
        assert.equal(await billRows.first().getAttribute("aria-pressed"),"true");
      }
      const paymentDetails = billDetails.getByRole("region",{name:"Payment details"});
      await paymentDetails.getByText(/Transaction #201/).waitFor();
      await paymentDetails.getByText(/UPI-9001/).waitFor();
      await billDetails.getByRole("button",{name:"Reprint receipt",exact:true}).waitFor();
      assert.equal(await paymentDetails.locator(".payment-line").count(),2);
      if (mobile) {
        const bounds = await billDetails.boundingBox();
        assert(bounds.width < width && bounds.height < height);
        assert(Math.abs(bounds.x * 2 + bounds.width - width) < 2);
        assert(Math.abs(bounds.y * 2 + bounds.height - height) < 2);
        await page.setViewportSize({width:568,height:320});
        const scroll = billDetails.locator(".history-receipt-scroll");
        const close = billDetails.getByRole("button",{name:"Close",exact:true});
        const closeBefore = await close.boundingBox();
        await scroll.evaluate(element => { element.scrollTop = element.scrollHeight; });
        assert(await scroll.evaluate(element => element.scrollTop > 0));
        assert.deepEqual(await close.boundingBox(),closeBefore);
        const compact = await billDetails.boundingBox();
        assert(compact.y >= 10 && compact.y + compact.height <= 310);
        await page.setViewportSize({width,height});
      }
      await billDetails.locator(".history-status.green").getByText("Paid",{exact:true}).waitFor();
      const closeDetails = () => billDetails.getByRole("button",{name:mobile ? "Close" : "Close bill details",exact:true}).click();
      await closeDetails();

      await btn("Filters").click();
      await btn("Status, All statuses").click();
      await page.getByRole("option",{name:"Part paid"}).click();
      await btn("Apply filters").click();
      await loaded();
      await billRows.getByText("Bill #102",{exact:true}).waitFor();
      await billRows.getByText("Part paid",{exact:true}).waitFor();
      await fit();
      await billRows.first().click();
      await billDetails.locator(".history-status.amber").getByText("Part paid",{exact:true}).waitFor();
      await closeDetails();
      await btn("Filters").click();
      await btn("Status, Part paid").click();
      await page.getByRole("option",{name:"Cancelled"}).click();
      await btn("Apply filters").click();
      await billRows.locator(".history-status.history-cancelled").getByText("Cancelled",{exact:true}).waitFor();
      await billRows.first().click();
      await billDetails.locator(".history-status.history-cancelled").getByText("Cancelled",{exact:true}).waitFor();
      assert.equal(await billDetails.getByRole("button",{name:"Reprint receipt"}).count(),0);
      await closeDetails();
      await btn("Clear search").click();
      await loaded();
      await billRows.getByText("Bill #101",{exact:true}).waitFor();
      assert.deepEqual(await controls(),initialControls);

      if (width === 1366) {
        const refundPath = "**/api/orders/101/refund/";
        const detailPath = "**/api/orders/101/";
        const refundedList = url => url.pathname === "/api/orders/" && url.searchParams.get("history") === "refunded";
        let refunded;
        await page.route(refundPath, route => {
          assert.equal(route.request().method(),"POST");
          assert.deepEqual(route.request().postDataJSON(),{reason:"Guest returned payment",reference:"refund-42",confirmed:true});
          refunded = {...paidBill,refund_quote:null,refund:{
            ...refundQuote,id:17,operator:user.username,at:now,reason:"Guest returned payment",reference:"REFUND-42",
          }};
          return route.fulfill({json:refunded});
        });
        await page.route(detailPath, route => refunded ? route.fulfill({json:refunded}) : route.fallback());
        await page.route(refundedList, route =>
          route.fulfill({json:{count:1,results:[refunded],next:null,previous:null}}));
        await billRows.filter({hasText:"Bill #101"}).click();
        await billDetails.getByRole("button",{name:"Refund bill",exact:true}).click();
        const refundForm = billDetails.getByRole("form",{name:"Record refund"});
        await refundForm.getByLabel("Refund reason").fill("Guest returned payment");
        await refundForm.getByLabel("Refund reference (optional)",{exact:true}).fill("refund-42");
        const confirmRefund = refundForm.getByRole("button",{name:"Record refund"});
        assert(await confirmRefund.isDisabled());
        await refundForm.getByRole("checkbox",{name:"I have returned the full amount"}).check();
        await confirmRefund.click();
        await billDetails.getByRole("region",{name:"Refund details"}).getByText("REFUND-42",{exact:false}).waitFor();
        await closeDetails();
        await btn("Filters").click();
        await btn("Status, All statuses").click();
        await page.getByRole("option",{name:"Refunded"}).click();
        await btn("Apply filters").click();
        await billRows.getByText("Refunded",{exact:true}).waitFor();
        await btn("Clear search").click();
        await loaded();
        await page.unroute(refundPath);
        await page.unroute(detailPath);
        await page.unroute(refundedList);
      }

      // Keep the History toolbar and totals fixed while a longer bill list scrolls.
      const scrollBills = Array.from({length:12}, (_,index) => ({...paidBill,id:200-index}));
      await page.route(closedBillsPath, route =>
        route.fulfill({json:{count:scrollBills.length,results:scrollBills,previous:null,next:null}}));
      await btn("Search").click();
      await billRows.last().getByText("Bill #189",{exact:true}).waitFor({state:"attached"});
      const checkBillRowsFit = async () => {
        const clipped = await billRows.evaluateAll(rows => rows.flatMap(row => {
          const { top, bottom } = row.getBoundingClientRect();
          const content = row.querySelectorAll(".history-location,.history-when,.history-status,strong");
          return [...content].filter(element => {
            const bounds = element.getBoundingClientRect();
            return bounds.top < top - 1 || bounds.bottom > bottom + 1;
          }).map(element => element.textContent.trim());
        }));
        assert.deepEqual(clipped,[],"Every bill row should fit its full contents");
      };
      await checkBillRowsFit();
      const headerPositions = () => page.locator(".collections,.history-title,.history-tools")
        .evaluateAll(elements => elements.map(element => element.getBoundingClientRect().top));
      const positions = await headerPositions();
      const results = page.getByRole("region",{name:"Bill results"});
      await results.hover();
      await page.mouse.wheel(0,600);
      await page.waitForFunction(() => document.querySelector(".history-list").scrollTop > 0);
      assert.equal(await page.locator(".pos-content").evaluate(el => el.scrollTop),0);
      assert.deepEqual(await headerPositions(),positions);
      await btn("Search").click();
      await loaded();
      assert.equal(await results.evaluate(el => el.scrollTop),0);
      if (mobile) {
        await page.setViewportSize({width:568,height:320});
        assert(await results.evaluate(el => el.clientHeight > 48 && el.scrollHeight > el.clientHeight));
        await checkBillRowsFit();
        await page.setViewportSize({width,height});
      }
      await page.unroute(closedBillsPath);

      // Exercise the last round of a scrolled bill without touching a live register.
      const active = structuredClone(orders[2]);
      const last = active.rounds[0];
      const previous = Array.from({ length: 8 }, (_,i) => ({ ...last, id: 10+i, status:"served" }));
      active.rounds = [...previous, last];
      const billsPath = url => url.pathname === "/api/orders/" && url.searchParams.get("status") === "open";
      const roundPath = "**/api/orders/3/rounds/3/";
      let billsResponse;
      await page.route(billsPath, async route => {
        await billsResponse?.promise;
        return route.fulfill({json:{count:1,results:[active],next:null,previous:null}});
      });
      let roundResponse;
      await page.route(roundPath, async route => {
        assert.equal(route.request().method(),"PATCH");
        await roundResponse.promise;
        const payload = route.request().postDataJSON();
        last.status = payload.status;
        if (payload.status === "cancelled") {
          assert.match(payload.reason,/^Duplicate order.*Entered twice$/);
          last.reason = payload.reason;
        }
        return route.fulfill({json:active});
      });
      await btn(mobile ? "Orders" : "Billing").click();
      await refresh();
      await page.locator(".round:nth-child(9).submitted").waitFor();
      const round = page.locator(".round:nth-child(9)");
      await round.getByRole("button",{name:"Cancel round",exact:true}).click();
      const cancellation = page.getByRole("region",{name:"Cancel round 9?",exact:true});
      assert.equal(await page.getByRole("dialog",{name:"Cancel round 9?"}).count(),0);
      assert(await cancellation.getByRole("button",{name:"Confirm cancellation"}).isDisabled());
      await cancellation.getByRole("button",{name:"Keep round"}).click();
      await round.getByRole("button",{name:"Cancel round",exact:true}).click();
      await cancellation.getByRole("radio",{name:"Duplicate order"}).check();
      await cancellation.getByLabel("Notes (optional)").fill("Entered twice");
      roundResponse = Promise.withResolvers();
      try {
        await cancellation.getByRole("button",{name:"Confirm cancellation"}).click();
      } finally {
        roundResponse.resolve();
      }
      await page.locator(".round:nth-child(9).cancelled").waitFor();
      assert.equal(await page.locator(".round.served").count(),8);
      last.status = "submitted";
      delete last.reason;
      await refresh();
      await page.locator(".round:nth-child(9).submitted").waitFor();
      await page.locator(".bill-lines").evaluate(el => el.scrollTop = el.scrollHeight);
      const layout = () => page.evaluate(() => {
        const rect = selector => {
          const {x,y,width,height} = document.querySelector(selector).getBoundingClientRect();
          return [x,y,width,height];
        };
        return [rect(".detail"),rect(".bill-lines"),rect(".round:last-child .line"),rect(".grand-total"),
          rect(document.querySelector(".checkout") ? ".due strong" : ".order-picker")];
      });
      const initial = await layout();
      const serviceMessage = page.getByText("Serve or cancel every round before collecting payment.",{exact:true});
      await page.locator(".detail").getByText(await serviceMessage.innerText(),{exact:true}).waitFor();
      const payment = page.getByRole("region",{name:"Payment"});
      if (!mobile) {
        assert.equal(await payment.locator(".cash-pad").count(),1);
        assert.equal(await payment.getByText(await serviceMessage.innerText(),{exact:true}).count(),0);
        assert(await payment.getByRole("button",{name:"Confirm payment"}).isDisabled());
      }
      const cancel = await btn("Cancel round").boundingBox();
      const print = await btn("Print bill").boundingBox();
      for (const [action, step, badge] of [
        ["Accept","accepted","Accepted"],
        ["Start preparing","preparing","Preparing"],
        ["Mark ready","ready","Ready"],
        ["Mark served","served","Served"],
      ]) {
        assert.equal(await page.locator(".detail").getByRole("button",{name:"Split bill"}).count(),0);
        if (!mobile) assert(await btn("Split bill").isDisabled());
        assert.deepEqual(await btn("Cancel round").boundingBox(),cancel,"Round controls moved");
        roundResponse = Promise.withResolvers();
        const delayRefresh = mobile && step === "ready";
        if (delayRefresh) billsResponse = Promise.withResolvers();
        try {
          await btn(action).click();
          await page.locator(".detail[aria-busy=true]").waitFor();
          assert(await btn(action).isDisabled());
          assert.equal(await btn(action).evaluate(button => getComputedStyle(button).cursor),"default");
        } finally {
          roundResponse.resolve();
        }
        try {
          await page.locator(".round:last-child."+step).waitFor();
          if (delayRefresh) {
            await btn("Billing").click();
            await page.getByRole("heading",{name:"Open bills",exact:true}).waitFor();
            await btn("Orders").click();
            await page.locator(".round:last-child.ready").waitFor();
            await page.locator(".bill-lines").evaluate(el => el.scrollTop = el.scrollHeight);
          }
        } finally {
          if (delayRefresh) {
            billsResponse.resolve();
            billsResponse = null;
          }
        }
        if (mobile) await page.locator(".order-picker").click();
        await page.locator('.ticket[aria-pressed="true"] .tag').getByText(badge,{exact:true}).waitFor();
        if (mobile) await btn("Close orders").click();
        assert.equal(await page.locator(".desk > .message").count(),0);
        assert.deepEqual(await layout(),initial,"Bill shifted after "+action);
        assert.deepEqual(await btn("Print bill").boundingBox(),print,"Print moved after "+action);
      }
      if (mobile) assert.equal(await btn("Split bill").count(),0);
      else {
        assert(await btn("Split bill").isEnabled());
        const cash = payment.getByRole("textbox",{name:"Cash received"});
        await cash.fill("125");
        assert(await payment.getByRole("button",{name:"Confirm payment"}).isEnabled());
      }
      await serviceMessage.waitFor({state:"detached"});
      await page.unroute(roundPath);
      await page.unroute(billsPath);
      await refresh();
      await btn("Accept").waitFor();
    }
    await page.keyboard.press("F2");
    await page.locator(".table-face").first().click();
    await page.locator(".seat-summary button").first().click();
    await waitForBilling();
    await fit();
    if (width >= 1024) {
      const rect=await page.locator(".collect-footer button").boundingBox();
      assert(rect.y+rect.height<=height);
    }
    // The full cash panel must fit before any Playwright action can auto-scroll it.
    const paymentFits = async () => {
      const problems = await page.evaluate(() => {
        const panel = document.querySelector(".checkout").getBoundingClientRect();
        const issues = [];
        for (const el of document.querySelectorAll(".pos-content.fixed,.checkout,.collection,.checkout-body")) {
          if (el.scrollTop || el.scrollHeight > el.clientHeight + 1) issues.push(el.className);
        }
        for (const el of document.querySelectorAll(".checkout button,.due,.change,.checkout input")) {
          const r = el.getBoundingClientRect();
          if (r.height && (r.top < panel.top - 1 || r.bottom > Math.min(panel.bottom,innerHeight) + 1))
            issues.push(el.textContent || el.className);
        }
        return issues;
      });
      assert.deepEqual(problems, []);
    };
    assert.equal(await page.locator(".detail").getByRole("button",{name:"Split bill"}).count(),0);
    if (mobile) {
      assert.equal(await btn("Split bill").count(),0);
      await page.locator(".collect-now").click();
    }
    const split = page.locator(".checkout .due").getByRole("button",{name:"Split bill",exact:true});
    await split.waitFor();
    await paymentFits();
    await split.click();
    assert.equal(await page.getByRole("dialog",{name:"Split bill"}).count(),0);
    await btn("Selected items").click();
    await btn("Pay for one more Coffee").click();
    assert.equal(await btn("Pay for one more Coffee").isDisabled(), true);
    await page.getByLabel("Use multiple payment methods").check();
    assert.equal(await page.locator(".methods").count(),0);
    await page.getByLabel("Cash amount").fill("75");
    await page.getByLabel("Card amount").fill("50");
    await btn("Continue to payment").click();
    await page.getByLabel("Terminal reference").waitFor();
    assert.equal(await page.getByLabel("Cash received",{exact:true}).inputValue(),"75.00");
    await btn("Edit split").click();
    await page.getByLabel("Use multiple payment methods").uncheck();
    await btn("Continue to payment").click();
    await page.locator(".checkout .due").getByRole("button",{name:"Edit split"}).waitFor();
    assert.equal(await btn("Split bill").count(),0);
    await paymentFits();
    await btn("Edit split").click();
    await btn("Cancel split").click();
    await split.waitFor();
    await page.locator(".cash-pad").waitFor();
    await fit();
    const received = page.getByLabel("Cash received", {exact:true});
    assert.equal(await received.inputValue(),"125.00");
    await btn("2").click();
    assert.equal(await received.inputValue(),"2");
    for (const amount of ["1500", "205.50", "150"]) {
      await received.fill(amount);
      await received.blur();
      assert.equal(await received.inputValue(), amount);
    }
    const backgrounds = selector => page.locator(selector).evaluate(el => getComputedStyle(el).backgroundColor);
    assert.equal(await backgrounds(".collection .due"),"rgb(255, 230, 210)");
    assert.equal(await backgrounds(".collection .methods button[aria-pressed=true]"),"rgb(23, 22, 24)");
    assert.equal(await backgrounds(".collection .collect-footer .primary"),"rgb(255, 152, 93)");
    const shortcuts = btn("Cash shortcuts");
    const initialY = (await shortcuts.boundingBox()).y;
    await shortcuts.click();
    assert.equal((await shortcuts.boundingBox()).y, initialY);
    const key = btn("1");
    const boundsBefore = await key.boundingBox();
    await key.hover();
    await page.mouse.down();
    assert.deepEqual(await key.boundingBox(), boundsBefore, "Pressing a key moved it");
    await page.mouse.up();
    assert.deepEqual(await key.boundingBox(), boundsBefore, "Releasing a key moved it");
    await paymentFits();
    if (width === 1366 || width === 390) {
      for (const [w,h] of mobile ? [[320,568],[568,320]] : [[1366,640],[1024,600]]) {
        await page.setViewportSize({width:w,height:h});
        await paymentFits();
      }
      await page.setViewportSize({width,height});
    }
    await btn("Exact").click();
    assert.equal(await backgrounds(".quick button[data-highlight]"),"rgb(255, 230, 210)");
    assert.equal(await page.locator(".change.has-change").count(),0);
    await btn("Clear input").click();
    await btn("+200").click();
    assert.equal(await backgrounds(".quick button[data-highlight]"),"rgb(255, 230, 210)");
    assert.equal(await backgrounds(".change.has-change"),"rgb(221, 244, 229)");
    await btn("Cash shortcuts").click();
    assert.equal(await page.locator(".change strong").innerText(),new Intl.NumberFormat(undefined, {style:"currency",currency:shop.currency,minimumFractionDigits:0}).format(75));
    const pay = page.locator(".collect-footer button");
    await paymentFits();
    const bounds = await pay.boundingBox();
    assert(bounds.y + bounds.height <= height + 1, "Collect button outside viewport");
    if (process.env.POS_CAPTURE && (width === 1366 || width===390)) await page.screenshot({path:join(process.env.POS_CAPTURE,"pos-"+width+".png")});
    if (width >= 1024) assert.equal(await page.locator(".checkout-body").evaluate(el=>el.scrollTop),0);
    const cashBeforePrint = await received.inputValue();
    if(mobile) {
      await btn("Back to open bills").click();
      await btn("Orders").click();
    }
    await btn("Print bill").click();
    await page.locator(".paper").waitFor();
    assert((await page.pdf({width:"80mm",height:"220mm"})).length>5000);
    await btn("Close").click();
    if(mobile) {
      await btn("Billing").click();
      await page.locator(".collect-now").click();
    } else assert.equal(await received.inputValue(),cashBeforePrint,"Printing cleared the cash entry");
    await btn("UPI").click();
    await page.getByLabel("UPI transaction reference").waitFor();
    await btn("Card").click();
    await page.getByLabel("Terminal reference").waitFor();
    await btn("Credit").click();
    assert.equal(await btn("Credit").getAttribute("aria-pressed"),"true");
    await btn("Cash").click();
    if (width===1366) {
      await pay.click();
      await page.locator("dialog button.primary").click();
      await btn("Check outcome").click();
      await page.getByText(/No result yet/).waitFor();
      await page.reload();
      await btn("Check outcome").waitFor();
      page.once("dialog", dialog=>dialog.accept());
      await btn("Stop if missing").click();
      await page.getByText(/Request stopped/).waitFor();
      assert.equal(sends,1);
      offline = true;
      await context.setOffline(true);
      await page.getByText(/Data may be stale/).waitFor({timeout: 11000});
      offline = false;
      await context.setOffline(false);
      await page.getByText(/Data may be stale/).waitFor({state:"detached"});
      assert.equal(sends,1);

      await btn("Dismiss").click();
      // Keep notifications for open bills and clear them as each bill is paid.
      let openOrders = [orders[0],orders[1]];
      orderEvents = openOrders.map((order,index) => ({
        id:index+1, action:"order_opened", order_id:order.id, table:order.table, seat_number:order.seat_number,
      }));
      await page.route(url => url.pathname === "/api/orders/" && url.searchParams.get("status") === "open",
        route => route.fulfill({json:{count:openOrders.length, next:null, previous:null, results:openOrders}}));
      await page.route("**/api/collections/", route => {
        const {bills,payments} = route.request().postDataJSON();
        const {order_id:id,amount} = bills[0];
        const order = openOrders.find(entry => entry.id === id);
        assert(order);
        const outstanding = (Number(order.outstanding) - Number(amount)).toFixed(2);
        assert.equal(payments[0].amount,amount);
        assert.equal(payments[0].cash_received,amount);
        const updated = { ...order, outstanding,
          collected:(Number(order.collected) + Number(amount)).toFixed(2),
          status:outstanding === "0.00" ? "paid" : "open" };
        openOrders = openOrders.map(entry => entry.id === id ? updated : entry).filter(entry => entry.status === "open");
        return route.fulfill({json:[updated]});
      });
      await refresh();
      const workspace = page.locator(".workspace-pos");
      const notifications = rail.getByRole("button",{name:"Notifications",exact:true});
      await notifications.getByText("2",{exact:true}).waitFor();
      await workspace.getByRole("button",{name:/Table 01.*#1/}).click();
      const columns = () => workspace.locator(":scope > .box").evaluateAll(elements => elements.map(element => {
        const {left, top, width, height} = element.getBoundingClientRect();
        return {left, top, width, height};
      }));
      const before = await columns();
      assert.equal(before.length, 3);
      const payCurrentBill = async () => {
        await pay.click();
        await page.getByRole("dialog").getByRole("button",{name:/Confirm .* received/}).click();
      };
      await split.click();
      await btn("Partial amount").click();
      await page.getByLabel("Partial amount",{exact:true}).fill("25");
      await btn("Continue to payment").click();
      assert.equal(await received.inputValue(),"25.00");
      await payCurrentBill();
      await split.waitFor();
      assert.equal(await received.inputValue(),"100.00");
      assert.equal(await btn("Edit split").count(),0);
      await payCurrentBill();
      await notifications.getByText("1",{exact:true}).waitFor();
      await notifications.click();
      const inbox = page.getByRole("dialog",{name:"Notifications"});
      assert.equal(await inbox.getByRole("button",{name:/#1$/}).count(),0);
      await inbox.getByRole("button",{name:/#2$/}).waitFor();
      await btn("Close").click();
      await workspace.locator(".detail").getByText("Order #2").waitFor();
      await payCurrentBill();
      await workspace.getByText("No open orders",{exact:true}).waitFor();
      assert.equal(await notifications.locator(".notification-count").count(),0);
      const emptyPayment = workspace.getByRole("region",{name:"Payment"});
      const zero = new Intl.NumberFormat(undefined,{style:"currency",currency:shop.currency,maximumFractionDigits:0}).format(0);
      assert.equal(await emptyPayment.locator(".due strong").innerText(),zero);
      assert.equal(await received.inputValue(),"");
      assert(await received.isDisabled());
      assert(await emptyPayment.getByRole("button",{name:"1",exact:true}).isDisabled());
      assert(await pay.isDisabled());
      assert.deepEqual(await columns(),before);
      assert.equal(await workspace.locator(".ticket").count(),0);
      assert.equal(await page.locator(".desk > .message").count(),0);
      await paymentFits();

      openOrders = [{...orders[1],id:4}];
      await refresh();
      await workspace.locator(".detail").getByText("Order #4").waitFor();
      await workspace.getByRole("button",{name:"Confirm payment"}).waitFor();
      assert.equal(await received.inputValue(),"125.00");
      assert.deepEqual(await columns(),before);
      await page.route("**/api/me/", route => route.fulfill({status:401,json:{detail:"Your session ended."}}));
      await page.reload();
      await page.getByRole("heading",{name:"Sign in",exact:true}).waitFor();
      assert(await btn("Sign in").isEnabled());
      assert.equal(await page.locator(".workspace-pos").count(),0);
    }
    console.log("PASS",width,height);
    await page.close();
  }
  const tunnelPage = await context.newPage();
  tunnelPage.setDefaultTimeout(5500);
  tunnelPage.on("pageerror",error => errors.push(error.message));
  await tunnelPage.goto(tunnelOrigin);
  await tunnelPage.evaluate(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = milliseconds => timeout(milliseconds === 15000 ? 100 : milliseconds);
  });
  const loginRoute = tunnelOrigin + "/api/auth/login/";
  let releaseLogin;
  await tunnelPage.route(loginRoute, route => new Promise(resolve => {
    releaseLogin = async () => {
      await route.abort().catch(() => {});
      resolve();
    };
  }), { times: 1 });
  await tunnelPage.getByLabel("Username").fill(user.username);
  await tunnelPage.getByLabel("Password").fill("browser-check-fixture");
  const firstLogin = tunnelPage.waitForRequest(loginRoute);
  await tunnelPage.getByRole("button",{name:"Sign in",exact:true}).click();
  await firstLogin;
  await tunnelPage.getByRole("alert").getByText("The restaurant server took too long to respond. Try again.").waitFor();
  assert(await tunnelPage.getByRole("button",{name:"Sign in",exact:true}).isEnabled());
  await releaseLogin();

  await tunnelPage.goto(tunnelOrigin);
  await tunnelPage.getByLabel("Username").fill(user.username);
  await tunnelPage.getByLabel("Password").fill("browser-check-fixture");
  await tunnelPage.getByRole("button",{name:"Sign in",exact:true}).click();
  const reconnect = tunnelPage.getByRole("link",{name:"Reconnect to VS Code",exact:true});
  await reconnect.waitFor();
  assert.equal(await reconnect.getAttribute("href"),"/?reconnect=1");

  await context.addCookies([{name:"test-tunnel-session",value:"authorized",url:tunnelOrigin,secure:true,httpOnly:true}]);
  await reconnect.click();
  assert.equal(new URL(tunnelPage.url()).search,"?reconnect=1");
  await tunnelPage.getByLabel("Username").fill(user.username);
  await tunnelPage.getByLabel("Password").fill("browser-check-fixture");
  await tunnelPage.getByRole("button",{name:"Sign in",exact:true}).click();
  await tunnelPage.getByRole("button",{name:"Cashier account",exact:true}).waitFor();
  await tunnelPage.close();
  assert.deepEqual(errors,[]);
  const sw=readFileSync(join(dist,"sw.js"),"utf8");
  const assets=JSON.parse(sw.match(/^const ASSETS=(\[.*?\]),/)[1]);
  assert(assets.some(p=>p.endsWith(".js")) && assets.some(p=>p.endsWith(".css")));
  for (const file of assets) assert(!file.startsWith("/api/") && existsSync(join(dist,file)));
  const manifest=JSON.parse(readFileSync(join(dist,"app.webmanifest"),"utf8"));
  assert.equal(manifest.display,"standalone");
  console.log("Static cache and manifest verified.");
} finally { await context.close(); }
