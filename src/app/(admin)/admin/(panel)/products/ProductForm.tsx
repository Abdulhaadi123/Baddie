"use client";

import Link from "next/link";
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { AdminForm, CheckField, ColorField, Input, Select, Submit, Textarea, type FormAction } from "@/components/admin/forms";
import { ContentsEditor, SizesEditor, type FragranceOption } from "@/components/admin/ProductEditors";
import { GalleryField, ImageField, type LibraryItem } from "@/components/admin/MediaFields";
import { Card } from "@/components/admin/ui";
import { CONCENTRATIONS, FAMILIES, GENDERS, INTENSITY_LABEL, LINES, MOODS } from "@/data/catalog/taxonomy";
import { KIND_LABELS, PRODUCT_STATUSES, TRIMS, TRIM_LABELS } from "@/lib/product-meta";
import { slugify } from "@/lib/slug";
import type { ProductRecord } from "@/server/db/schema";

/**
 * The add / edit product form. One form, seven cards. Fields that depend on the kind of product (sizes for a single
 * fragrance, contents for a set) swap in place. Everything is checked again on the server; the form only makes the
 * common mistakes hard to make.
 */

export interface ProductFormProps {
  action: FormAction;
  /** null when adding a product */
  product: ProductRecord | null;
  fragrances: FragranceOption[];
  library: LibraryItem[];
  lowStock: number;
  /** where a new product goes in the lists until someone changes it */
  nextSortOrder: number;
}

const list = (items: readonly string[]) => items.join(", ");
const lines = (items: readonly string[]) => items.join("\n");

export function ProductForm({ action, product, fragrances, library, lowStock, nextSortOrder }: ProductFormProps) {
  const [kind, setKind] = useState<string>(product?.kind ?? "fragrance");
  const [line, setLine] = useState<string>(product?.line ?? "flag");
  const [name, setName] = useState(product?.name ?? "");
  const [status, setStatus] = useState<string>(product?.status ?? "draft");
  const isSet = kind !== "fragrance";
  const fragranceLine = line === "set" ? "flag" : line;
  const setStock = product && isSet ? product.stock : null;

  return (
    <AdminForm action={action}>
      {product && <input type="hidden" name="id" value={product.id} />}
      {isSet && <input type="hidden" name="line" value="set" />}

      <div className="adm-grid" data-split="main">
        <div className="stack">
          <Card title="Basics">
            <div className="adm-form">
              <div className="adm-form-grid">
                <Input label="Name" name="name" defaultValue={product?.name} required maxLength={60} autoComplete="off" placeholder="Velvet Riot" onChange={(e) => setName(e.target.value)} />
                <Input
                  label="Web address"
                  name="slug"
                  defaultValue={product?.slug}
                  maxLength={60}
                  autoComplete="off"
                  spellCheck={false}
                  optional={!product}
                  placeholder={slugify(name) || "velvet-riot"}
                  hint={product ? "Part of the page address. Changing it breaks links people have saved." : "Part of the page address. Leave it empty to make it from the name."}
                />
              </div>
              <Input label="Tagline" name="tagline" defaultValue={product?.tagline} maxLength={120} optional placeholder="Beautifully dangerous." hint="The short line under the name on cards and the product page." />
              <div className="adm-form-grid">
                <Select label="Kind" name="kind" defaultValue={kind} options={Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))} onChange={(e) => setKind(e.target.value)} />
                {!isSet && (
                  <Select
                    label="Line"
                    name="line"
                    defaultValue={fragranceLine}
                    options={LINES.filter((l) => l.id !== "set").map((l) => ({ value: l.id, label: l.name }))}
                    onChange={(e) => setLine(e.target.value)}
                    hint="The line sets the bottle shape the shop draws when there is no picture."
                  />
                )}
                <Select label="Made for" name="gender" defaultValue={product?.gender ?? "unisex"} options={GENDERS.map((g) => ({ value: g.id, label: g.label }))} />
                <Select label="Concentration" name="concentration" defaultValue={product?.concentration ?? "Eau de Parfum"} options={[...CONCENTRATIONS]} />
              </div>
              <Input label="SKU" name="sku" defaultValue={product?.sku} maxLength={40} optional placeholder="BD-1027" hint="Your own stock code. Shown on the product page." />
            </div>
          </Card>

          <Card title="Price">
            <div className="adm-form">
              <div className="adm-form-grid">
                <Input label={isSet ? "Price of the set (Rs)" : "Price (Rs)"} name="price" inputMode="numeric" defaultValue={product ? String(product.price) : ""} required placeholder="3200" hint={isSet ? "What the customer pays for the whole set." : "The price of the smallest size. Bigger sizes add their extra price below."} />
                <Input label="Sale price (Rs)" name="salePrice" inputMode="numeric" defaultValue={product?.salePrice ? String(product.salePrice) : ""} optional placeholder="2800" hint="Leave empty for no sale. It must be lower than the price." />
              </div>
              {isSet &&
                (product ? (
                  <p className="muted">
                    <b style={{ color: "var(--adm-text)" }}>{setStock}</b> {setStock === 1 ? "set" : "sets"} in stock. Count or adjust it on the <Link href={`/admin/inventory?product=${product.id}`}>Inventory page</Link>.
                  </p>
                ) : (
                  <Input label="Sets in stock" name="stock" inputMode="numeric" defaultValue="0" hint="How many complete sets you can sell today. Change it later on the Inventory page." />
                ))}
            </div>
          </Card>

          <Card title={isSet ? "What is in the set" : "Sizes"}>
            {isSet ? (
              <ContentsEditor initial={product?.contains ?? []} fragrances={fragrances} kind={kind} />
            ) : (
              <SizesEditor initial={product?.variants ?? null} line={fragranceLine} productId={product?.id ?? null} />
            )}
          </Card>

          <Card title="Scent">
            <div className="adm-form">
              <div className="adm-form-grid">
                <Select label="Main scent family" name="familyMain" defaultValue={product?.families[0] ?? "amber"} options={FAMILIES.map((f) => ({ value: f.id, label: f.name }))} />
                <Select label="How strong" name="intensity" defaultValue={String(product?.intensity ?? 3)} options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n} · ${INTENSITY_LABEL[n]}` }))} />
              </div>
              <fieldset className="adm-fieldset">
                <legend>Also belongs to <i style={{ fontWeight: 500, fontStyle: "normal", color: "var(--adm-muted)" }}>(up to two more)</i></legend>
                <div className="adm-checks">
                  {FAMILIES.map((f) => (
                    <CheckField key={f.id} name="familyMore" value={f.id} label={f.name} defaultChecked={product?.families.slice(1).includes(f.id)} />
                  ))}
                </div>
              </fieldset>
              <fieldset className="adm-fieldset">
                <legend>Moods <i style={{ fontWeight: 500, fontStyle: "normal", color: "var(--adm-muted)" }}>(up to three, used by the discovery quiz and shop filter)</i></legend>
                <div className="adm-checks">
                  {MOODS.map((m) => (
                    <CheckField key={m.id} name="moods" value={m.id} label={m.label} defaultChecked={product?.moods.includes(m.id)} />
                  ))}
                </div>
              </fieldset>
              <div className="adm-form-grid">
                <Input label="Longevity" name="longevity" defaultValue={product?.longevity} optional maxLength={60} placeholder="10–12 hrs" />
                <Input label="Sillage" name="sillage" defaultValue={product?.sillage} optional maxLength={60} placeholder="Bold" />
              </div>
              <div className="adm-form-grid">
                <Input label="Top notes" name="notesTop" defaultValue={product ? list(product.notes.top) : ""} optional placeholder="Saffron, Pink Pepper, Bergamot" hint="Separate with commas." />
                <Input label="Heart notes" name="notesHeart" defaultValue={product ? list(product.notes.heart) : ""} optional placeholder="Damask Rose, Black Cherry" />
                <Input label="Base notes" name="notesBase" defaultValue={product ? list(product.notes.base) : ""} optional placeholder="Smoked Amber, Vanilla" />
              </div>
            </div>
          </Card>

          <Card title="Pictures">
            <div className="adm-form">
              <ImageField name="image" label="Main picture" initial={product?.image ?? null} library={library} defaultAlt={name || "Product picture"} hint="Shown on cards and as the first picture on the product page. Tall pictures (3:4) look best. PNG, JPEG, WebP or GIF, up to 5 MB." />
              <GalleryField name="gallery" label="More pictures" initial={product?.gallery ?? []} library={library} defaultAlt={name || "Product picture"} hint="Extra photos shown under the main one. Drag-free: use the arrows to put them in order." />
            </div>
          </Card>

          <Card title="Product page">
            <div className="adm-form">
              <Textarea label="Description" name="description" defaultValue={product?.description} optional rows={5} maxLength={2000} hint="The paragraph at the top of the page. Plain text." />
              <Textarea label="Story" name="story" defaultValue={product?.story} optional rows={5} maxLength={4000} />
              <div className="adm-form-grid">
                <Textarea label="How to wear it" name="howToWear" defaultValue={product ? lines(product.howToWear) : ""} optional rows={5} hint="One tip per line." />
                <Textarea label="Highlights" name="highlights" defaultValue={product ? lines(product.highlights) : ""} optional rows={5} hint="One per line. Leave empty to use the standard highlights for the line." />
              </div>
              <Textarea label="Care note" name="care" defaultValue={product?.care} optional rows={2} maxLength={400} />
            </div>
          </Card>
        </div>

        <div className="stack">
          <Card title="Status">
            <div className="adm-form">
              <Select label="Visibility" name="status" defaultValue={status} options={PRODUCT_STATUSES.map((s) => ({ value: s.id, label: s.label }))} onChange={(e) => setStatus(e.target.value)} hint={PRODUCT_STATUSES.find((s) => s.id === status)?.blurb} />
              {product && (
                <p className="muted" style={{ fontSize: "0.82rem" }}>
                  {product.status === "active" ? (
                    <Link href={`/product/${product.slug}`} target="_blank" rel="noopener" className="row" style={{ gap: "0.3rem" }}>
                      View in the shop <ExternalLink size={13} aria-hidden="true" />
                      <span className="sr"> (opens in a new tab)</span>
                    </Link>
                  ) : (
                    "Not visible in the shop until it is on sale."
                  )}
                </p>
              )}
            </div>
          </Card>

          <Card title="Look & labels">
            <div className="adm-form">
              <ColorField label="Liquid colour" name="tint" defaultValue={product?.tint ?? "#dd2630"} hint="Tints the bottle and the product's background." />
              <ColorField label="Print colour" name="accent" defaultValue={product?.accent ?? "#dd2630"} hint="The small print on the bottle." />
              <ColorField label="Name colour" name="nameColor" defaultValue={product?.nameColor ?? ""} optional hint="Only if the name on the bottle needs its own colour." />
              <Select label="Cap finish" name="trim" defaultValue={product?.trim ?? ""} options={[{ value: "", label: "Default for the line" }, ...TRIMS.map((t) => ({ value: t, label: TRIM_LABELS[t] }))]} />
              <fieldset className="adm-fieldset">
                <legend>Badges</legend>
                <div className="stack" style={{ gap: "0.5rem" }}>
                  <CheckField name="isNew" label="New arrival" defaultChecked={product?.isNew ?? true} />
                  <CheckField name="isBestseller" label="Best seller" defaultChecked={product?.isBestseller} />
                  <CheckField name="isTrending" label="Trending" defaultChecked={product?.isTrending} />
                  <CheckField name="isLimited" label="Limited edition" defaultChecked={product?.isLimited} />
                </div>
              </fieldset>
              <Input label="Popularity (0–100)" name="popularity" inputMode="numeric" defaultValue={String(product?.popularity ?? 50)} hint="Decides the order of the “Most popular” sort." />
              <Input label="Order in lists" name="sortOrder" inputMode="numeric" defaultValue={String(product?.sortOrder ?? nextSortOrder)} hint="Lower numbers come first when nothing else decides." />
            </div>
          </Card>

          {product && (
            <Card title="Stock">
              <p className="muted" style={{ fontSize: "0.85rem" }}>
                Stock is counted on the <Link href={`/admin/inventory?product=${product.id}`}>Inventory page</Link>, so every change is logged. Saving this form never changes it.
                {lowStock > 0 && <> Sizes at or below {lowStock} are flagged as running low.</>}
              </p>
            </Card>
          )}
        </div>
      </div>

      <div className="adm-savebar">
        <Submit variant="primary">{product ? "Save changes" : "Add product"}</Submit>
        <Link href="/admin/products" className="adm-btn" data-variant="ghost">
          {product ? "Back to products" : "Cancel"}
        </Link>
      </div>
    </AdminForm>
  );
}
