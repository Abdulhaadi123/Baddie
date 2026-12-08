import { ArrowDown, ArrowUp } from "lucide-react";
import { ActionButton, type FormAction } from "./forms";

/** Up and down buttons for a row in a list people can reorder. The end rows get only the arrow that can still move. */
export function OrderArrows({ action, id, name, first, last }: { action: FormAction; id: string; name: string; first: boolean; last: boolean }) {
  return (
    <span className="row" style={{ gap: "0.15rem", flexWrap: "nowrap" }}>
      {first ? (
        <span style={{ width: "2rem" }} aria-hidden="true" />
      ) : (
        <ActionButton action={action} fields={{ id, direction: "up" }} variant="ghost" title={`Move ${name} earlier`}>
          <ArrowUp size={15} aria-hidden="true" />
          <span className="sr">Move {name} earlier</span>
        </ActionButton>
      )}
      {last ? (
        <span style={{ width: "2rem" }} aria-hidden="true" />
      ) : (
        <ActionButton action={action} fields={{ id, direction: "down" }} variant="ghost" title={`Move ${name} later`}>
          <ArrowDown size={15} aria-hidden="true" />
          <span className="sr">Move {name} later</span>
        </ActionButton>
      )}
    </span>
  );
}
