import { notFound } from "next/navigation";
import { QaVial } from "./QaVial";

/** Internal visual-QA page: renders the 3D vial on its own. Hidden unless NEXT_PUBLIC_QA=1. */
export default function Page() {
  if (process.env.NEXT_PUBLIC_QA !== "1") notFound();
  return <QaVial />;
}
