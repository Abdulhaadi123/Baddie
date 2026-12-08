import { PageIntro } from "@/components/shop/PageIntro";
import { Button } from "@/components/ui/Button";

/** What the home page shows while nothing is on sale (a brand-new database, or everything archived). */
export function EmptyShop({ message }: { message?: string }) {
  return (
    <PageIntro
      eyebrow="Back soon"
      title={<>The shelves are <em>being restocked</em></>}
      intro={message ?? "There is nothing on sale right now. Please check back soon."}
    >
      <Button href="/contact" variant="ghost">Contact us</Button>
    </PageIntro>
  );
}
