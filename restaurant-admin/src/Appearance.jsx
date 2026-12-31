import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, LayoutGrid, List, RotateCcw, Smartphone, Upload } from "lucide-react";
import { MenuBrand, MenuDish, MenuSurface } from "../../shared/MenuLook.jsx";
import { fonts, imagePath, themes } from "../../shared/menu-theme.js";
import { api, errorMessage } from "./api.js";
import { Button } from "./ui.jsx";
import "./appearance.css";

function Preview({ name, appearance, logo, products }) {
  const title = appearance.title.trim();
  const labels = ["menu", name, ...products.map(product => product.category)];
  const showTitle = title && !labels.some(label => label?.trim().toLowerCase() === title.toLowerCase());
  return <section className="appearance-preview" id="appearance-preview" aria-label="Customer preview">
    <div className="preview-label"><Smartphone size={17} /><h2>Live preview</h2><span>Customer menu</span></div>
    <MenuSurface className="preview-screen" appearance={appearance}>
      <div className="preview-brand"><MenuBrand name={name} logo={logo} /></div>
      <div className="preview-list">
        {showTitle && <p className="preview-title">{title}</p>}
        {products.length ? <div className="live-products">
          {products.map(product => <MenuDish key={product.id} product={product}>
            {!product.orderable ? <strong>Sold out</strong> :
              <span className="preview-add">{product.variants.length || product.groups.length ? "Choose options" : "Add"}</span>}
          </MenuDish>)}
        </div> : <p>No available products yet. Add products to your menu to see them here.</p>}
      </div>
    </MenuSurface>
    <p className="preview-caption">Preview uses up to three available products. <a href="#products">Manage products</a></p>
  </section>;
}

export default function Appearance({ data, onSaved, handleExpired }) {
  const { restaurant, products } = data;
  const [name, setName] = useState(restaurant.name);
  const [look, setLook] = useState(restaurant.appearance);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const picker = useRef(null);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const logo = file ? preview : imagePath(look.logo);
  const defaults = restaurant.default_appearance;
  const isDefault = !file && Object.keys(defaults).every(key => look[key] === defaults[key]);
  const dirty = !!file || name !== restaurant.name || Object.keys(look).some(k => look[k] !== restaurant.appearance[k]);
  const change = patch => setLook(current => ({ ...current, ...patch }));
  function pickLogo(event) {
    const selected = event.target.files[0];
    event.target.value = "";
    if (!selected) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(selected.type) || selected.size > 4 * 1024 * 1024) {
      setError("Choose a JPEG, PNG or WebP logo up to 4 MB.");
      return;
    }
    setError("");
    setFile(selected);
  }

  async function save(event) {
    event.preventDefault();
    if (!dirty || busy) return;
    if (!name.trim()) return setError("Enter a restaurant name.");
    setBusy(true);
    setError("");
    try {
      const changes = Object.fromEntries(Object.entries(look).filter(([key, value]) => value !== restaurant.appearance[key]));
      if (file) {
        const body = new FormData();
        body.append("file", file);
        changes.logo = (await api("images/", { method: "POST", payload: body })).id;
        // Keep the uploaded ID for a retry if the settings request fails.
        change({ logo: changes.logo });
        setFile(null);
      }
      const payload = { appearance: changes };
      if (name.trim() !== restaurant.name) payload.name = name.trim();
      const updated = await api("restaurant/", { method: "PATCH", payload });
      onSaved({ path: "restaurant/", success: "Menu appearance saved. Customers will see it when they open or refresh the menu." }, updated);
    } catch (failure) {
      if (!handleExpired(failure)) setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return <div className="appearance-grid">
    <form className="appearance-form panel" onSubmit={save}>
      <fieldset disabled={busy}>
        <div className="menu-template">
          <div>
            <h2 aria-live="polite">{isDefault ? "Default menu" : "Custom menu"}</h2>
            <p>{isDefault ? "Choose your colours, logo and layout below. Your dishes come from Products." :
              "Restore the original design and clear the logo and heading. Your restaurant name and products stay the same."}</p>
          </div>
          {!isDefault && <Button className="secondary small" onClick={() => {
            setLook(defaults); setFile(null); setError("");
          }}><RotateCcw size={15} />Restore default</Button>}
        </div>
        <div className="appearance-head"><h2>Restaurant identity</h2>
          <Button className="secondary small jump-preview" onClick={() => document.getElementById("appearance-preview").scrollIntoView()}>
            <Smartphone size={15} />Preview</Button>
        </div>
        <div className="logo-editor">
          <div className="logo-box">{logo ? <img alt="Restaurant logo" src={logo} /> : <ImagePlus size={25} />}</div>
          <div>
            <input hidden type="file" aria-label="Logo file" ref={picker} accept="image/png,image/jpeg,image/webp" onChange={pickLogo} />
            <div className="logo-actions">
              <Button className="secondary small" onClick={() => picker.current.click()}>
                <Upload size={15} />{logo ? "Change logo" : "Upload logo"}</Button>
              {logo && <Button className="remove-logo" onClick={() => { setFile(null); change({ logo: null }); }}>Remove</Button>}
            </div>
            <p>JPEG, PNG or WebP · Up to 4 MB</p>
          </div>
        </div>
        <div className="appearance-text">
          <label>Restaurant name<input name="name" value={name} required maxLength={120} onChange={e => setName(e.target.value)} /></label>
          <label>Menu heading<input name="title" value={look.title} maxLength={80} placeholder="Menu" onChange={e => change({ title: e.target.value })} /></label>
        </div>
        <p className="appearance-hint">The restaurant name also appears on your admin account. The heading is just for the menu.</p>
        <div className="appearance-divider" />
        <h2>Menu design</h2>
        <fieldset className="style-options">
          <legend>Colour theme</legend>
          <div className="palettes">
            {Object.entries(themes).map(([key, theme]) =>
              <button key={key} aria-pressed={look.theme === key} type="button"
                onClick={() => change({ theme: key, accent: "" })}>
                <span style={{ background: theme.paper, color: theme.accent }}>
                  <i style={{ background: theme.accent }} />{look.theme === key && <Check size={15} strokeWidth={3} />}
                </span>
                {theme.label}
              </button>)}
          </div>
        </fieldset>
        <div className="accent-option">
          <label>Accent colour
            <span><input type="color" name="accent" value={look.accent || themes[look.theme].accent}
              onChange={e => change({ accent: e.target.value })} />{(look.accent || themes[look.theme].accent).toUpperCase()}</span>
          </label>
          {look.accent && <button type="button" onClick={() => change({ accent: "" })}>Use theme colour</button>}
        </div>
        <fieldset className="style-options">
          <legend>Heading style</legend>
          <div className="font-options">{Object.entries(fonts).map(([key, font]) =>
            <button type="button" key={key} aria-pressed={look.font === key} onClick={() => change({ font: key })}>
              <span aria-hidden="true" style={{ fontFamily: font.family }}>Aa</span>{font.label}
            </button>)}</div>
        </fieldset>
        <fieldset className="style-options">
          <legend>Product layout</legend>
          <div className="layout-options">
            <button type="button" aria-pressed={look.layout === "cards"} onClick={() => change({ layout: "cards" })}>
              <LayoutGrid size={18} />Cards</button>
            <button type="button" aria-pressed={look.layout === "list"} onClick={() => change({ layout: "list" })}>
              <List size={19} />List</button>
          </div>
        </fieldset>
        {error && <p className="notice error" role="alert">{error}</p>}
        <div className="appearance-actions">
          <Button disabled={!dirty} onClick={() => {
            setName(restaurant.name); setLook(restaurant.appearance); setFile(null); setError("");
          }}>Discard</Button>
          <Button type="submit" className="primary" disabled={!dirty}>{busy ? "Saving…" : "Save changes"}</Button>
        </div>
      </fieldset>
    </form>
    <Preview name={name.trim() || restaurant.name} appearance={look} logo={logo} products={products} />
  </div>;
}
