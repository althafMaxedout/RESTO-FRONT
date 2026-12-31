import { Access, Avatar, Field, ownerName } from "./ui.jsx";

function Toggle({name,label,hint,values,update}) {
  return <label className="toggle between">
    <span>{label}<small>{hint}</small></span>
    <input type="checkbox" role="switch" name={name} checked={values[name]} onChange={e=>update(name,e.target.checked)}/>
  </label>;
}
export default function Fields({mode,step,restaurant,values,update,errors}) {
  const create=mode==="create";
  const owner=mode==="owner";
  const prefix=create?"owner_":"";
  function bind(name) {
    return {name,value:values[name],error:errors[name],onChange:e=>update(name,e.target.value)};
  }
  return <>
    {((create && step===0) || mode==="edit") && <>
      {!create && <h3>Basic information</h3>}
      <Field label="Restaurant name" {...bind("name")} autoComplete="organization" required maxLength={120}/>
      <Field label="Address" {...bind("address")} autoComplete="street-address" type="textarea" required maxLength={300}/>
      {!create && <h3>Contact information</h3>}
      <Field label="Restaurant phone" {...bind("contact_phone")} autoComplete="tel" type="tel" maxLength={32} optional/>
    </>}
    {((create && step===1) || mode==="edit") && <>
      {!create && <h3>Location</h3>}
      <div className="two">
        <Field label="Latitude" {...bind("latitude")} required inputMode="decimal" maxLength={12} hint="−90 to 90"/>
        <Field label="Longitude" {...bind("longitude")} required inputMode="decimal" maxLength={12} hint="−180 to 180"/>
      </div>
      {!create && <h3>Ordering configuration</h3>}
      <Field label="Ordering radius (metres)" {...bind("radius_m")} required inputMode="numeric" maxLength={4}
        hint="When location checks are on, customers must be within this distance to order. Choose 1–1,000 m."/>
      <Toggle name="accepting_orders" label="Accept customer orders" values={values} update={update}
        hint="Scheduled hours and table settings still apply."/>
    </>}
    {owner && <>
      <div className="identity inline">
        <Avatar name={ownerName(restaurant.owner)||restaurant.owner.email||restaurant.owner.username}/>
        <div><h3>{restaurant.name}</h3><p>{ownerName(restaurant.owner)}</p><p>{restaurant.owner.email||restaurant.owner.username}</p>
          <Access owner={restaurant.owner}/></div>
      </div>
      <Toggle name="is_active" label="Allow administrator sign-in" values={values} update={update}
        hint="This controls login access only. Customer ordering stays unchanged."/>
      <h3>Administrator information</h3>
    </>}
    {((create && step===2) || owner) && <>
      <div className="two">
        <Field label="First name" {...bind(prefix+"first_name")} maxLength={150} optional autoComplete="given-name"/>
        <Field label="Last name" {...bind(prefix+"last_name")} maxLength={150} optional autoComplete="family-name"/>
      </div>
      <Field label="Administrator email" type="email" {...bind(prefix+"email")} autoComplete="email" maxLength={254} required/>
      {owner && <div><h3>Change password</h3><p>Leave both fields empty to keep the current password.</p></div>}
      <Field label={create?"Password":"New password"} type="password" {...bind(prefix+"password")} maxLength={256} minLength={8}
        required={create} autoComplete="new-password" hint="Use at least 8 characters. Avoid common passwords, personal details and numbers alone."/>
      <Field label="Confirm password" type="password" {...bind("confirm_password")} maxLength={256}
        required={create||!!values.password} autoComplete="new-password"/>
    </>}
  </>;
}
