/**
 * What a form action returns to the form that called it. The server never throws validation problems at the browser:
 * it answers with this, and the form shows the message beside the field. `values` hands back what was typed (never a
 * password) because React clears an uncontrolled form once its action finishes.
 */
export interface FormState {
  ok?: boolean;
  /** shown beside the submit button on success */
  message?: string;
  /** shown above the form on failure */
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string | string[]>;
  /** anything the screen should show once, e.g. a freshly created invite link */
  data?: Record<string, string>;
}

/** Field names whose values are never echoed back to the browser. */
export const SECRET_FIELD = /pass|secret|token|current|confirm|^next$/i;
