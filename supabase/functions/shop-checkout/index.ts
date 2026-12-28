// Card checkout for All Afro Beauty. Creates a Stripe Checkout page on the shop owner's own Stripe account.
// The browser only sends product keys and quantities: prices, discount and shipping are worked out here.
// Secret needed (Edge Functions > Secrets): AAB_STRIPE_SECRET_KEY
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SITE = "4f040fa1-f800-4933-b6b8-597c4c201157";
const HOME = "https://allafrobeauty.com";
const ORIGINS = [HOME, "https://www.allafrobeauty.com"];
const PROMO = { code: "WELCOME20", percent: 20 };
const FREE_SHIP_CENTS = 7500;
// Delivery price in cents for orders under $75. Live payments stay off until the owner sets this.
const SHIPPING_CENTS: number | null = null;

// key: [name, price in cents]. Same list as index.html; the owner's admin prices replace these.
const PRODUCTS: Record<string, [string, number]> = {
  "Argan-Gold-Elixir": ["Afro Hair Oil", 3495],
  "Curl-Define-Cream": ["Curl Define Cream", 2495],
  "Deep-Moisture-Masque": ["Deep Moisture Masque", 2995],
  "Hair-Growth-Serum": ["Hair Growth Serum", 3995],
  "Dummy-10": ["Sulfur8 Medicated Hair & Scalp Conditioner", 1495],
  "Dummy-24": ["Shine 'n Jam Conditioning Gel Extra Hold", 1895],
  "blue-magic-coconut": ["Blue Magic Coconut Oil Hair Conditioner", 1295],
  "aunt-jackies-quench": ["Aunt Jackie's Quench! Moisture Intensive Leave-In Conditioner", 1895],
  "ikt-wax-stick": ["IKT Wax Stick", 1495],
  "cantu-wave-whip": ["Cantu Wave Whip Curling Mousse", 1795],
  "movit-shampoo": ["Movit Conditioning Neutralising Shampoo", 1395],
  "cscr-heat-protector": ["CSCR Heat Protector Spray", 1595],
  "kids-growth-oil": ["Kids Organics Growth Oil Remedy", 1495],
  "kids-shea-lotion": ["Kids Organics Shea Butter Hair Lotion", 1395],
  "blue-magic-scalp": ["Blue Magic Hair & Scalp Conditioner", 1295],
  "yaluosi-wax": ["Yaluosi Hair Wax Coconut Oil", 1195],
  "tropical-sheen-spray": ["Tropical Essence Shea Butter Sheen Hair Spray", 1295],
  "kuza-indian-hemp": ["Kuza 100% Indian Hemp Hair & Scalp Treatment", 1395],
  "softee-coconut-oil": ["Softee Coconut Oil", 1195],
  "cscr-keratin-spray": ["CSCR Keratin Repair Leave-In Conditioner Spray", 1695],
  "cantu-guava-conditioner": ["Cantu Guava Scalp Relief Conditioner", 1695],
  "cantu-guava-duo": ["Cantu Guava Shampoo & Conditioner Duo", 2995],
  "cantu-curling-cream": ["Cantu Coconut Curling Cream", 1995],
  "kids-hair-nutrition": ["Kids Organics Hair Nutrition Protein Conditioner", 1595],
  "creme-of-nature-color": ["Creme of Nature Exotic Shine Color", 1895],
  "youth-show": ["Youth Show Hair Soften Essence Capsules", 1995],
  "Dummy-04": ["Vaseline Cocoa Glow", 1295],
  "Dummy-05": ["Goldman For Men Body Lotion", 2295],
  "Dummy-13": ["Exfoliating Shower Gels", 1695],
  "Dummy-22": ["Face & Body Scrubs", 1995],
  "Dummy-09": ["Face & Body Serum", 2795],
  "Dummy-14": ["Egyptian Beauty Oil", 2495],
  "Dummy-23": ["Body Oil", 1395],
  "drm-vitc-serum": ["Dr. Meinaier Vitamin C Whitening Face Serum", 2195],
  "collagen-face-wash": ["Collagen Snail Deep Cleansing Face Wash", 1495],
  "collagen-clay-mask": ["Collagen Snail White Clay Mask", 1895],
  "collagen-facial-oil": ["Collagen Snail Facial Oil", 1695],
  "movit-original": ["Movit Baby Jelly Original", 895],
  "movit-cocoa": ["Movit Baby Jelly Cocoa Butter", 995],
  "sleeping-baby": ["Sleeping Baby Petroleum Jelly", 1495],
  "Dummy-01": ["Pretty White Lightening Body Lotion", 2195],
  "Dummy-02": ["Lemon Clear Beauty Lotion", 1795],
  "Dummy-03": ["Perfect Glow Carrot Clarifying Lotion", 2395],
  "Dummy-06": ["Paw Paw Clarifying Lotion", 1595],
  "Dummy-21": ["Papaya Clear Lotion", 1895],
  "Dummy-20": ["Bravia Unifying Body Lotion Range", 3295],
  "Dummy-17": ["B.B. Clear 5 in 1 Clarifying Cream", 2695],
  "Dummy-19": ["Be Men Energy Bright Clarifying Cream", 2895],
  "Dummy-07": ["GlutaMAX AHA Super Whitening Beauty Milk", 2595],
  "Dummy-18": ["Lightening Body Oil", 1995],
  "bb-clear-cream": ["B.B. Clear Lightening Care Cream 5 in 1", 2500],
  "bb-clear-lotion": ["B.B. Clear Lightening Lotion 5 in 1", 2495],
  "eclat-white": ["Eclat White Lightening & Moisturizer Lotion", 2195],
  "lemon-clear-dsc": ["Lemon Clear Dark Spots Corrector Cream", 995],
  "derma-carrot": ["Derma Carrot Plus Clarifying Body Lotion", 1995],
  "drm-snail-day": ["Dr. Meinaier Snail Whitening Day Cream", 2295],
  "drm-dark-spot": ["Dr. Meinaier Whitening Cream Dark Spot Corrector", 2495],
  "collagen-whitening": ["Collagen Snail Whitening Cream", 1995],
  "beauty-plus": ["All Afro Beauty Beauty Plus Gummies", 3000],
  "Dummy-16": ["Ankara Print Earrings", 1195],
  "Dummy-12": ["Ankara Print Accessories", 995],
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const secret = () => (Deno.env.get("AAB_STRIPE_SECRET_KEY") || "").trim();
function mode(k: string): "off" | "test" | "live" {
  if (/^(sk|rk)_test_/.test(k)) return "test";
  if (/^(sk|rk)_live_/.test(k)) return SHIPPING_CENTS === null ? "off" : "live";
  return "off";
}

async function stripe(path: string, form?: Record<string, string>) {
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    method: form ? "POST" : "GET",
    headers: { Authorization: "Bearer " + secret(), ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  const data = await r.json();
  if (!r.ok) console.error("stripe", path.split("/").slice(0, 2).join("/"), r.status, data?.error?.code, data?.error?.type);
  return { ok: r.ok, status: r.status, data };
}

async function ownerPrices(): Promise<Record<string, number>> {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const r = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/shop_public", {
    method: "POST",
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ p_site: SITE }),
  });
  if (!r.ok) throw new Error("prices");
  const out: Record<string, number> = {};
  for (const o of await r.json()) if (o.p != null && Number(o.p) > 0) out[o.k] = Math.round(Number(o.p) * 100);
  return out;
}

async function coupon(): Promise<string | null> {
  const id = "AAB_" + PROMO.code + "_" + PROMO.percent;
  const got = await stripe("coupons/" + id);
  if (got.ok) return id;
  if (got.status !== 404) return null;
  const made = await stripe("coupons", { id, percent_off: String(PROMO.percent), duration: "once", name: PROMO.code });
  return made.ok || made.data?.error?.code === "resource_already_exists" ? id : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);
  try {
    // deno-lint-ignore no-explicit-any
    let body: any;
    try { body = await req.json(); } catch { return json({ ok: false, error: "bad_request" }, 400); }
    if (!body || typeof body !== "object") return json({ ok: false, error: "bad_request" }, 400);
    const m = mode(secret());

    if (body.action === "status") return json({ ok: true, mode: m });
    if (m === "off") return json({ ok: false, error: "off" }, 503);

    if (body.action === "check") {
      const id = String(body.session || "");
      if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(id)) return json({ ok: false, error: "bad_request" }, 400);
      const s = await stripe("checkout/sessions/" + id);
      if (!s.ok) return json({ ok: false, error: "stripe" }, 502);
      return json({ ok: true, paid: s.data.payment_status === "paid" });
    }
    if (body.action !== "pay" || !Array.isArray(body.items) || !body.items.length || body.items.length > 80) return json({ ok: false, error: "bad_request" }, 400);

    const prices = await ownerPrices();
    const form: Record<string, string> = {};
    const seen = new Set<string>();
    let sub = 0, i = 0;
    for (const it of body.items) {
      const k = String(it?.k || ""), q = Number(it?.q);
      if (!Object.hasOwn(PRODUCTS, k) || seen.has(k) || !Number.isInteger(q) || q < 1 || q > 50) return json({ ok: false, error: "bad_request" }, 400);
      seen.add(k);
      const cents = prices[k] ?? PRODUCTS[k][1];
      sub += cents * q;
      form[`line_items[${i}][quantity]`] = String(q);
      form[`line_items[${i}][price_data][currency]`] = "aud";
      form[`line_items[${i}][price_data][unit_amount]`] = String(cents);
      form[`line_items[${i}][price_data][product_data][name]`] = PRODUCTS[k][0];
      i++;
    }
    const promo = body.promo === true;
    const total = sub - (promo ? Math.round(sub * PROMO.percent / 100) : 0);
    // The shopper must have been looking at the same total (one cent allowed for rounding).
    if (!(Math.abs(Number(body.total) - total) <= 1)) return json({ ok: false, error: "price_changed" }, 409);

    if (promo) {
      const c = await coupon();
      if (!c) return json({ ok: false, error: "stripe" }, 502);
      form["discounts[0][coupon]"] = c;
    }
    const free = total >= FREE_SHIP_CENTS;
    const ship = "shipping_options[0][shipping_rate_data]";
    form[ship + "[type]"] = "fixed_amount";
    form[ship + "[fixed_amount][currency]"] = "aud";
    form[ship + "[fixed_amount][amount]"] = String(free ? 0 : SHIPPING_CENTS ?? 0);
    form[ship + "[display_name]"] = free ? "Free shipping" : SHIPPING_CENTS === null ? "Shipping (TEST: price not set yet)" : "Shipping";

    const origin = ORIGINS.includes(req.headers.get("origin") || "") ? req.headers.get("origin")! : HOME;
    const test = m === "test" ? "testpay=1&" : "";
    form.mode = "payment";
    form["shipping_address_collection[allowed_countries][0]"] = "AU";
    form["phone_number_collection[enabled]"] = "true";
    form["metadata[shop]"] = "allafrobeauty.com";
    form.success_url = `${origin}/?${test}paid={CHECKOUT_SESSION_ID}`;
    form.cancel_url = `${origin}/?${test}bag=1`;
    const s = await stripe("checkout/sessions", form);
    if (!s.ok || !s.data.url) return json({ ok: false, error: "stripe" }, 502);
    return json({ ok: true, url: s.data.url });
  } catch (e) {
    console.error("checkout", e instanceof Error ? e.message : "error");
    return json({ ok: false, error: "server" }, 500);
  }
});
