export const basic = ["name","address","contact_phone"];
export const locationKeys = ["latitude","longitude","radius_m","accepting_orders"];
export const account = ["first_name","last_name","email","password"];
export const steps = [basic,locationKeys,[...account.map(k=>"owner_"+k),"confirm_password"]];
export const titles = ["Restaurant information","Location & ordering","Administrator account","Review & create"];

export function initialForm(mode,restaurant) {
  if (mode==="create") return Object.fromEntries(steps.flat().map(k=>[k,k==="accepting_orders"?true:""]));
  if (mode==="owner") {
    const {first_name,last_name,email,is_active} = restaurant.owner;
    return {first_name,last_name,email,is_active,password:"",confirm_password:""};
  }
  return Object.fromEntries([...basic,...locationKeys].map(key=>[key,restaurant[key]]));
}

export function validate(values, keys) {
  const errors={};
  for(const key of keys) {
    const value=String(values[key]??"").trim();
    if (["name","address","latitude","longitude","radius_m","owner_email","owner_password"].includes(key) && !value) {
      errors[key]="This field is required.";
    } else if (key==="latitude" || key==="longitude") {
      const limit=key==="latitude"?90:180;
      if(!/^[+-]?(?:\d+(?:\.\d{0,6})?|\.\d{1,6})$/.test(value) || Math.abs(Number(value))>limit)
        errors[key]="Use a number from −"+limit+" to "+limit+" with up to 6 decimal places.";
    } else if(key==="radius_m" && (!/^\d+$/.test(value)||Number(value)<1||Number(value)>1000)) {
      errors[key]="Enter a whole number from 1 to 1,000.";
    } else if (["owner_email","email"].includes(key) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      errors[key]="Enter a valid administrator email.";
    } else if (["owner_password","password"].includes(key) && values[key]) {
      if (values[key].length<8) errors[key]="Use at least 8 characters.";
      else if (/^\d+$/.test(values[key])) errors[key]="Use more than numbers alone.";
    } else if(key==="confirm_password" && values[key] !== (values.owner_password??values.password)) {
      errors[key]="The passwords do not match.";
    }
  }
  return errors;
}

export function payloadFor(mode,values,initial) {
  const payload={};
  for(const key of Object.keys(initial)) {
    if (mode!=="create" && (key==="confirm_password" || initial[key]===values[key])) continue;
    const value = values[key];
    payload[key] = key==="radius_m" ? Number(value) :
      typeof value==="string" && !key.endsWith("password") ? value.trim() : value;
  }
  return payload;
}

export function backendField(message,fields) {
  return fields.find(key=>message.startsWith(key.replaceAll("_"," ")+" · "));
}
