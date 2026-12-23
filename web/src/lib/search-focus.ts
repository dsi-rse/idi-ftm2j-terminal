/**
 * The query parameter that asks the companies index to put the cursor in the
 * search rail, and the link that sets it. Shared by the navbar's search link,
 * which writes it, and the companies index, which reads it and then clears it.
 */
export const SEARCH_FOCUS_PARAM = "focus";
export const SEARCH_FOCUS_VALUE = "search";
export const SEARCH_FOCUS_HREF = `/companies?${SEARCH_FOCUS_PARAM}=${SEARCH_FOCUS_VALUE}`;
