import { useEffect, useState } from "react";
import { StaffGate, Modal, Topbar } from "../../shared/StaffGate.jsx";
import { createClient } from "../../shared/staff-client.js";

const client = createClient("restaurant-platform-token");
const paths = { login: "main-admin/login/", profile: "main-admin/me/", logout: "main-admin/logout/" };

function RestaurantFields({ restaurant }) {
  return <div className="fields">
    <label>Restaurant name<input name="name" maxLength={120} defaultValue={restaurant?.name} required /></label>
    <label>Address<input name="address" maxLength={300} defaultValue={restaurant?.address} required /></label>
    <label>Restaurant phone (optional)
      <input type="tel" name="contact_phone" maxLength={32} defaultValue={restaurant?.contact_phone} />
    </label>
    <label>Latitude<input name="latitude" type="number" min="-90" max="90" step=".000001" defaultValue={restaurant?.latitude} required /></label>
    <label>Longitude<input name="longitude" type="number" min="-180" max="180" step=".000001" defaultValue={restaurant?.longitude} required /></label>
    <label>Ordering radius (metres)<input name="radius_m" type="number" min="1" max="1000" defaultValue={restaurant?.radius_m} required /></label>
    <label className="check wide"><input type="checkbox" name="accepting_orders" defaultChecked={restaurant?.accepting_orders ?? true} /> Accept customer orders</label>
  </div>;
}

function OwnerFields({ owner, create }) {
  return <div className="fields">
    <label>Admin first name (optional)
      <input name={create ? "owner_first_name" : "first_name"} maxLength={150} defaultValue={owner?.first_name} />
    </label>
    <label>Admin last name (optional)
      <input name={create ? "owner_last_name" : "last_name"} maxLength={150} defaultValue={owner?.last_name} />
    </label>
    <label className="wide">Restaurant admin email
      <input type="email" name={create ? "owner_email" : "email"} maxLength={254} defaultValue={owner?.email} required />
    </label>
    <label>{create ? "Password" : "New password"}
      <input type="password" name={create ? "owner_password" : "password"} maxLength={256} minLength={8} autoComplete="new-password" required={create} />
    </label>
    <label>Confirm password
      <input type="password" name="confirm_password" maxLength={256} autoComplete="new-password" required={create} />
    </label>
    {!create && <label className="check wide"><input type="checkbox" name="is_active" defaultChecked={owner.is_active} /> Allow this admin to sign in</label>}
  </div>;
}

function Editor({ kind, restaurant, close, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const create = kind === "create";
  const editOwner = kind === "owner";
  const title = create ? "Add restaurant and admin" : editOwner ? "Manage restaurant admin" : "Edit restaurant";

  async function save(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const password = create ? values.owner_password : values.password;
    if ((create || editOwner) && (password || "") !== values.confirm_password) {
      setError("The passwords do not match.");
      return;
    }
    let route;
    if (editOwner) {
      route = "main-admin/owners/" + restaurant.owner.id + "/";
      values.is_active = values.is_active === "on";
      if (!password) delete values.password;
      delete values.confirm_password;
    } else {
      route = create ? "main-admin/restaurants/" : "main-admin/restaurants/" + restaurant.id + "/";
      values.accepting_orders = values.accepting_orders === "on";
      values.radius_m = Number(values.radius_m);
    }
    setBusy(true);
    setError("");
    try {
      await client.request(route, { method: create ? "POST" : "PATCH", payload: values });
      onSaved(create ? "Restaurant and admin account created." : editOwner ? "Owner access updated." : "Restaurant settings saved.");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={title} close={close} busy={busy}>
      <form className="dialog-form" onSubmit={save}>
        {!editOwner && <fieldset><legend>Restaurant details</legend><RestaurantFields restaurant={restaurant} /></fieldset>}
        {(editOwner || create) && <fieldset>
          <legend>Owner sign-in</legend>
          <OwnerFields create={create} owner={restaurant?.owner} />
          {editOwner && <p className="dialog-note">Leave both password fields empty to keep the current password.</p>}
        </fieldset>}
        {error && <p className="error-message" role="alert">{error}</p>}
        <div className="form-actions"><button className="primary" disabled={busy}>{busy ? "Saving…" : title}</button></div>
      </form>
    </Modal>
  );
}

function RestaurantRow({ restaurant, open }) {
  const owner = restaurant.owner;
  const ownerName = [owner?.first_name, owner?.last_name].filter(Boolean).join(" ");
  const login = owner?.email || owner?.username;
  const access = owner ? (owner.is_active ? "Active" : "Disabled") : "Unassigned";

  return (
    <tr>
      <td><strong>{restaurant.name}</strong><small>{restaurant.address}</small></td>
      <td>{restaurant.contact_phone || <span className="muted">Not provided</span>}</td>
      <td>
        {ownerName ? <><strong>{ownerName}</strong><small>{login}</small></> : login || <span aria-label="No admin assigned">—</span>}
      </td>
      <td><span className={"status-pill" + (owner?.is_active ? " good" : "")}>{access}</span></td>
      <td>
        <span className={"status-pill" + (restaurant.accepting_orders ? " good" : "")}>
          {restaurant.accepting_orders ? "Open" : "Paused"}
        </span>
      </td>
      <td><div className="actions">
        <button onClick={() => open("restaurant", restaurant)}>Edit details</button>
        {owner && <button onClick={() => open("owner", restaurant)}>Owner access</button>}
      </div></td>
    </tr>
  );
}

function Directory({ user, signOut }) {
  const [page, setPage] = useState(1);
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    client.request("main-admin/restaurants/?page=" + page, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) { setResult(data); setError(""); } })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [page, revision]);

  function open(kind, restaurant) {
    setEditing({ kind, restaurant });
    setMessage("");
  }

  function saved(detail) {
    setMessage(detail);
    setEditing(null);
    refresh(value => value + 1);
  }

  return <>
    <Topbar initials="PA" title="Platform administration" account={user.username} signOut={signOut} />
    <main className="staff-content">
      <div className="page-title">
        <div><h1>Restaurants</h1><p>Onboard restaurants and manage their admin accounts.</p></div>
        <button className="primary" onClick={() => open("create")}>Add restaurant and admin</button>
      </div>
      {message && <p className="notice" role="status">{message}</p>}
      {error && <p className="error-message" role="alert">{error} <button onClick={() => refresh(value => value + 1)}>Retry</button></p>}
      <section className="panel directory">
        <div className="panel-head"><strong>Restaurant directory</strong>{result && <span>{result.count} {result.count === 1 ? "restaurant" : "restaurants"}</span>}</div>
        {!result ? <p className="panel-body" role="status">Loading restaurants…</p>
          : result.results.length === 0 ? <p className="panel-body">Add your first restaurant to set up its admin account.</p>
          : <div className="table-scroll"><table>
            <thead><tr>
              <th scope="col">Restaurant</th>
              <th scope="col">Phone</th>
              <th scope="col">Restaurant admin</th>
              <th scope="col">Admin access</th>
              <th scope="col">Ordering</th>
              <th scope="col">Actions</th>
            </tr></thead>
            <tbody>{result.results.map(restaurant => (
              <RestaurantRow key={restaurant.id} restaurant={restaurant} open={open} />
            ))}</tbody>
          </table></div>}
        {result && (result.previous || result.next) && (
          <div className="page-nav"><span>Page {page}</span>
            <button disabled={!result.previous} onClick={() => setPage(value => value - 1)}>Previous</button>
            <button disabled={!result.next} onClick={() => setPage(value => value + 1)}>Next</button>
          </div>
        )}
      </section>
    </main>
    {editing && <Editor {...editing} onSaved={saved} close={() => setEditing(null)} />}
  </>;
}

export default function App() {
  return (
    <StaffGate client={client} className="platform" role="platform" paths={paths} initials="PA"
      title="Platform administration" hint="Use your Django superuser account to manage restaurants.">
      {(user, signOut) => <Directory user={user} signOut={signOut} />}
    </StaffGate>
  );
}
