"use client";

import Link from "next/link";
import { AdminForm, CheckField, ColorField, Input, Submit, Textarea, type FormAction } from "@/components/admin/forms";
import { ProductPicker, type PickableProduct } from "@/components/admin/ProductPicker";
import { Card } from "@/components/admin/ui";
import type { CollectionRecord } from "@/server/db/schema";

export function CollectionForm({ action, collection, products }: { action: FormAction; collection: CollectionRecord | null; products: PickableProduct[] }) {
  return (
    <AdminForm action={action}>
      {collection && <input type="hidden" name="id" value={collection.id} />}
      <Card title="Details">
        <div className="adm-form">
          <Input label="Name" name="name" defaultValue={collection?.name} required maxLength={60} autoComplete="off" placeholder="Limited Edition" />
          <Input label="Tagline" name="tagline" defaultValue={collection?.tagline} optional maxLength={120} placeholder="Small batches. Then gone." hint="A longer line for the collection page and the menus." />
          <Textarea label="Description" name="blurb" defaultValue={collection?.blurb} optional rows={3} maxLength={400} hint="Shown on the tile." />
          <ColorField label="Tile colour" name="tint" defaultValue={collection?.tint ?? "#dd2630"} hint="The glow behind the tile. The shop makes a pale version of it for backgrounds." />
          <CheckField name="active" label="Show this collection in the shop" hint="Untick to hide it without losing it." defaultChecked={collection?.active ?? true} />
        </div>
      </Card>
      <Card title="Fragrances">
        <ProductPicker products={products} selected={collection?.productIds ?? []} cover={collection?.cover ?? ""} />
      </Card>
      <div className="adm-savebar">
        <Submit variant="primary">{collection ? "Save changes" : "Create collection"}</Submit>
        <Link href="/admin/collections" className="adm-btn" data-variant="ghost">
          {collection ? "Back to collections" : "Cancel"}
        </Link>
      </div>
    </AdminForm>
  );
}
