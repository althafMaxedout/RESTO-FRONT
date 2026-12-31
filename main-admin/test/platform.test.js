import test from "node:test";
import assert from "node:assert/strict";
import { timeline, directoryCSV, directoryPath } from "../src/data.js";
import { initialForm, validate, payloadFor, steps, backendField } from "../src/forms.js";

test("calendar buckets cover month ends, years and local midnight",()=>{
  const data={today:"2024-03-31", registrations:{"2023-12-31":3,"2024-02-29":2,"2024-03-01":1,"2024-03-31":2}};
  assert.deepEqual(timeline(data,"6m").map(v=>v.count),[0,0,3,0,2,3]);
  assert.equal(timeline(data,"12m").length,12);
  assert.equal(timeline(data,"30d").reduce((n,x)=>n+x.count,0),2);
  assert.equal(timeline(data,"7d").at(-1).count,2);
});

test("directory queries and CSV use only the intended fields",()=>{
  assert.match(directoryPath({search:"a+b & c"},2,10),/page=2&page_size=10&search=a%2Bb\+%26\+c/);
  const csv=directoryCSV([{name:'=1+"x"',owner:{email:"@name",password:"never"},contact_phone:"+1",address:"north,west"}]);
  assert.ok(csv.includes(`"'=1+""x"""`));
  assert.ok(csv.includes(`"'@name"`));
  assert.ok(!csv.includes("never"));
});

test("wizard validates each step without submitting intermediate credentials",()=>{
  const values=initialForm("create");
  assert.equal(values.accepting_orders,true);
  assert.ok(validate(values,steps[0]).name);
  Object.assign(values,{latitude:"-90",longitude:"180.000000",radius_m:"1000"});
  assert.deepEqual(validate(values,steps[1]),{});
  Object.assign(values,{latitude:"90.1",longitude:"10.0000001",radius_m:"0"});
  assert.equal(Object.keys(validate(values,steps[1])).length,3);
  Object.assign(values,{owner_email:"invalid",owner_password:"12345678",confirm_password:""});
  assert.equal(Object.keys(validate(values,steps[2])).length,3);
  assert.equal(backendField("owner email · Already in use.",Object.keys(values)),"owner_email");
});

test("owner changes cannot modify ordering or submit stored credentials",()=>{
  const restaurant={owner:{is_active:true,email:"x@example.com",first_name:"",last_name:""},accepting_orders:true};
  const initial=initialForm("owner",restaurant);
  assert.deepEqual(payloadFor("owner",{...initial,accepting_orders:false,is_active:false},initial),{is_active:false});
  const details=initialForm("edit",restaurant);
  assert.deepEqual(payloadFor("edit",{...details,name:" New ",email:"x@example.com"},details),{name:"New"});
});
