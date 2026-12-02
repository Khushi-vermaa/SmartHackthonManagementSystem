import { get, set } from 'react-hook-form';

/**
 * Small react-hook-form resolver for a Zod schema.
 * Works with Zod 3 AND Zod 4 (both expose `error.issues`), so it never throws
 * the "Uncaught (in promise) ZodError" that a version-mismatched
 * @hookform/resolvers causes.
 */
export const zodResolver = (schema) => async (values) => {
  const result = await schema.safeParseAsync(values);
  if (result.success) return { values: result.data, errors: {} };

  const errors = {};
  const arrayLevel = [];
  for (const issue of result.error.issues || []) {
    const path = issue.path.map(String);
    if (!path.length) continue;
    // Error on the array itself (e.g. "At least 2 members are required"): attach after the children.
    if (path.length === 1 && path[0] === 'members') { arrayLevel.push(issue); continue; }
    const key = path.join('.');
    if (!get(errors, key)) set(errors, key, { type: issue.code, message: issue.message });
  }
  for (const issue of arrayLevel) {
    const existing = errors.members || [];
    existing.message = issue.message;
    existing.type = issue.code;
    errors.members = existing;
  }
  return { values: {}, errors };
};
