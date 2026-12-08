/**
 * Resolvers for the multi-valued demographics (race, ethnicity) of a participant.
 *
 * Documents indexed by the new ETL store `race` / `ethnicity` as objects whose `code`, `display` and
 * `another_category` are arrays. Documents indexed before it store `race` with single strings and `ethnicity` as a
 * plain string (deprecated QCEthnicity). Accept every shape so the API can be deployed before every study is
 * re-indexed.
 */
type ListValue = string | string[] | null | undefined;

export const toList = (value: ListValue): string[] => {
  if (value === undefined || value === null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
};

/**
 * Resolves `code`, `display` or `another_category` of a multi-valued demographic as a list. A missing or empty value
 * resolves to null rather than [], so clients falling back on a placeholder (`value?.display || '-'`) keep working.
 */
export const resolveDemographicList =
  (field: 'code' | 'display' | 'another_category') =>
  (parent: Record<string, ListValue>): string[] | null => {
    const values = toList(parent?.[field]);
    return values.length ? values : null;
  };

/**
 * Resolves the deprecated `ethnicity` String field, kept so clients still querying it as a scalar keep working.
 * A legacy plain string is returned as is. A multi-valued ethnicity is flattened to its display values (falling back to
 * its codes when no display is indexed), joined with ', '.
 */
export const resolveLegacyEthnicity = (parent: Record<string, unknown>): string | null => {
  const value = parent?.ethnicity;
  if (typeof value === 'string') {
    return value;
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const { code, display } = value as Record<string, ListValue>;
  const displays = toList(display);
  const values = displays.length ? displays : toList(code);
  return values.length ? values.join(', ') : null;
};

/** Resolves `race` or `ethnicity`: a legacy plain string is not a multi-valued demographic, so it resolves to null. */
export const resolveMultiValueDemographics =
  (field: 'race' | 'ethnicity') =>
  (parent: Record<string, unknown>): Record<string, unknown> | null => {
    const value = parent?.[field];
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  };
