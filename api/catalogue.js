"use strict";

const routes = new Map([
  ["phones", "morzine_retail_phones"],
  ["parts", "morzine_retail_parts"],
  ["models", "morzine_retail_models"],
  ["variants", "vitrine_parts_for_model"],
]);

function textField(value, required = false) {
  if (value == null && !required) return null;
  if (typeof value !== "string" || (required && !value.trim())) {
    throw new Error("Invalid catalogue field");
  }
  return value;
}

function mapRows(rows, project) {
  if (!Array.isArray(rows)) throw new Error("Invalid catalogue");
  return rows.map(project);
}

function phone(row, origin) {
  if (!Number.isFinite(row.price_eur) || row.price_eur <= 0) throw new Error("Invalid retail price");
  let photo = null;
  if (typeof row.photo === "string") {
    try {
      const url = new URL(row.photo);
      if (url.origin === origin && !url.username && !url.password && !url.search &&
          !url.hash && url.pathname.startsWith("/storage/v1/object/public/")) photo = url.href;
    } catch { /* The catalogue can still display the model illustration. */ }
  }
  return {
    id: textField(row.id, true), brand: textField(row.brand, true), model: textField(row.model, true),
    storage: textField(row.storage), color: textField(row.color), grade: textField(row.grade), price_eur: row.price_eur, photo,
  };
}

function part(row) {
  if (typeof row.in_stock !== "boolean") throw new Error("Invalid part availability");
  return { brand: textField(row.brand), model: textField(row.model), name: textField(row.name, true),
    quality: textField(row.quality), in_stock: row.in_stock };
}

module.exports = async function catalogue(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  function send(status, payload) {
    res.statusCode = status;
    res.end(JSON.stringify(payload));
  }
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(405, { error: "Méthode non autorisée." });
  }
  const params = new URL(req.url, "http://localhost").searchParams;
  const type = params.get("type");
  const args = {};
  if (type === "variants") {
    const brand = params.get("brand")?.trim();
    const model = params.get("model")?.trim();
    if (params.size !== 3 || !brand || brand.length > 50 || !model || model.length > 100)
      return send(400, { error: "Marque ou modèle invalide." });
    Object.assign(args, { p_slug: "morzinecapture", p_brand: brand, p_model: model });
  } else if (params.size !== 1 || !routes.has(type)) {
    return send(400, { error: "Catalogue inconnu." });
  }
  try {
    const origin = new URL(process.env.SUPABASE_URL).origin;
    const key = process.env.SUPABASE_ANON_KEY;
    if (!key || !origin.startsWith("https://")) throw new Error("Catalogue settings unavailable");
    const response = await fetch(new URL("/rest/v1/rpc/" + routes.get(type), origin), {
      method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(args), redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Catalogue request failed");
    const data = await response.json();
    let result;
    switch (type) {
      case "phones":
        result = { local: mapRows(data.local, row => phone(row, origin)), partner: mapRows(data.partner, row => phone(row, origin)) };
        break;
      case "parts": result = { parts: mapRows(data.parts, part) }; break;
      case "models": result = { models: mapRows(data, row => ({ brand: textField(row.brand, true), model: textField(row.model, true) })) }; break;
      case "variants":
        result = { variants: mapRows(data.tomorrow, row => ({
          type: textField(row.part_type, true), label: textField(row.label), quality: textField(row.quality),
        })) };
        break;
    }
    res.setHeader("Vercel-CDN-Cache-Control", type === "models" ? "public, s-maxage=3600" : "public, s-maxage=15");
    return send(200, result);
  } catch {
    return send(503, { error: "Le catalogue est momentanément indisponible." });
  }
};
