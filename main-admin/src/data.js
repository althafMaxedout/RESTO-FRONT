export function timeline({ today, registrations }, period) {
  // Work with calendar dates from the platform, independent of the browser's time zone.
  const end = new Date(today+"T00:00:00Z");
  const monthly = period.endsWith("m");
  const length = parseInt(period,10);
  const counts = new Map();
  for (const [date,value] of Object.entries(registrations)) {
    const key = monthly ? date.slice(0,7) : date;
    counts.set(key,(counts.get(key)||0)+value);
  }
  const format = options=>new Intl.DateTimeFormat(undefined,{timeZone:"UTC",...options});
  const short = format(monthly ? {month:"short"} : {month:"short",day:"numeric"});
  const long = format(monthly ? {month:"long",year:"numeric"} : {month:"short",year:"numeric",day:"numeric"});
  return Array.from({length},(_,i)=>{
    const date = new Date(end);
    const distance = length-1-i;
    if (monthly) date.setUTCMonth(end.getUTCMonth()-distance,1);
    else date.setUTCDate(end.getUTCDate()-distance);
    return { label:short.format(date), title:long.format(date), count:counts.get(date.toISOString().slice(0,monthly?7:10))||0 };
  });
}

export function directoryPath(filters,page,size) {
  const params = new URLSearchParams({page:String(page),page_size:String(size)});
  for (const [key,value] of Object.entries(filters)) if(value) params.set(key,value);
  return "restaurants/?"+params;
}

function cell(value) {
  let text = String(value??"");
  if (/^\s*[=+@\-\t\r\n]/.test(text)) text = "'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}

export function directoryCSV(rows) {
  const header = ["Restaurant","Address","Phone","Administrator","Email","Access","Ordering","Registered"];
  const lines = rows.map(({name,address,contact_phone,owner,accepting_orders,registered_at})=>[
    name,address,contact_phone,[owner?.first_name,owner?.last_name].filter(Boolean).join(" "),owner?.email,
    owner ? owner.is_active ? "Active":"Disabled":"Unassigned",accepting_orders?"Open":"Paused",registered_at
  ]);
  return [header,...lines].map(line=>line.map(cell).join(",")).join("\r\n");
}
