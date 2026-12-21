/**
 * What Claude may see of a response. A shape names every allowed field, so a field added
 * to the database later stays hidden until someone lists it here.
 *
 * - `true`: the value as it is, with anything personal inside it removed
 * - `"typed-by-visitors"`: text people typed, hidden when it looks like contact details
 * - an object: only these fields, for one record or for each record of a list
 */
export type Shape = true | "typed-by-visitors" | { readonly [field: string]: Shape }

const PERSONAL_FIELD =
  /^(user|users|admins|createdBy|reviewedBy|updatedBy|decidedBy|uploader|actor|by)$|(email|phone|password|secret|apiKey|ipAddress|userAgent|userId|ById)$/i

export const isPersonalField = (field: string) => PERSONAL_FIELD.test(field)

const LOOKS_LIKE_CONTACT = /@|(?:\d[\s-]?){7,}/

type Json = Record<string, unknown>
const isRecord = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value)

function withoutPersonalFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutPersonalFields)
  if (!isRecord(value)) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([field]) => !isPersonalField(field))
      .map(([field, child]) => [field, withoutPersonalFields(child)])
  )
}

export function project(value: unknown, shape: Shape): unknown {
  if (value === null || value === undefined) return value
  if (shape === true) return withoutPersonalFields(value)
  if (shape === "typed-by-visitors") return LOOKS_LIKE_CONTACT.test(String(value)) ? "[hidden]" : value
  if (Array.isArray(value)) return value.map((item) => project(item, shape))
  if (!isRecord(value)) return undefined
  return Object.fromEntries(
    Object.entries(shape)
      .filter(([field]) => value[field] !== undefined)
      .map(([field, childShape]) => [field, project(value[field], childShape)])
  )
}

export const fields = (...names: string[]): Record<string, true> => Object.fromEntries(names.map((name) => [name, true as const]))
