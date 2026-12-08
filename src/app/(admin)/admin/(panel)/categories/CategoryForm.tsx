"use client";

import Link from "next/link";
import { AdminForm, CheckField, ColorField, Input, Select, Submit, Textarea, type FormAction } from "@/components/admin/forms";
import { Card } from "@/components/admin/ui";
import type { CategoryRecord } from "@/server/db/schema";

export interface LinkSuggestion {
  href: string;
  label: string;
}

export function CategoryForm({ action, category, products, links }: { action: FormAction; category: CategoryRecord | null; products: { id: string; name: string }[]; links: LinkSuggestion[] }) {
  return (
    <AdminForm action={action}>
      {category && <input type="hidden" name="id" value={category.id} />}
      <Card title="Details">
        <div className="adm-form">
          <Input label="Name" name="name" defaultValue={category?.name} required maxLength={60} autoComplete="off" placeholder="Women’s Perfumes" />
          <Textarea label="Description" name="blurb" defaultValue={category?.blurb} optional rows={2} maxLength={200} hint="One line under the name on the tile." />
          <div className="adm-field">
            <Input label="Link" name="href" defaultValue={category?.href} required maxLength={200} list="category-links" autoComplete="off" spellCheck={false} placeholder="/shop?gender=women" hint="Where the tile goes. Stays inside the shop: start with / (pick a suggestion or type your own)." />
            <datalist id="category-links">
              {links.map((l) => (
                <option key={l.href} value={l.href}>
                  {l.label}
                </option>
              ))}
            </datalist>
          </div>
          <Select label="Tile picture" name="cover" defaultValue={category?.cover ?? products[0]?.id} options={products.map((p) => ({ value: p.id, label: p.name }))} hint="The tile shows this fragrance's picture." />
          <ColorField label="Tile colour" name="tint" defaultValue={category?.tint ?? "#dd2630"} hint="The glow behind the tile." />
          <CheckField name="active" label="Show this category in the shop" hint="Untick to hide it without losing it." defaultChecked={category?.active ?? true} />
        </div>
      </Card>
      <div className="adm-savebar">
        <Submit variant="primary">{category ? "Save changes" : "Create category"}</Submit>
        <Link href="/admin/categories" className="adm-btn" data-variant="ghost">
          {category ? "Back to categories" : "Cancel"}
        </Link>
      </div>
    </AdminForm>
  );
}
