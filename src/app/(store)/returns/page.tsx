import { PolicyPage, policyMetadata } from "@/components/pages/PolicyPage";

export const generateMetadata = () => policyMetadata("returns");

/** The text is editable in the admin panel (Content → Pages) and uses the live delivery, return and contact settings. */
export default function Page() {
  return <PolicyPage slug="returns" crumb="Returns" eyebrow="Peace of mind" />;
}
