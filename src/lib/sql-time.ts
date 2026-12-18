import { Prisma } from "@prisma/client"

/**
 * Prisma stores DateTime as UTC in "timestamp without time zone" columns, but sends
 * a Date parameter as timestamptz. Converting through UTC keeps raw SQL right
 * whatever time zone the database session uses.
 */
export function utcTimestamp(date: Date): Prisma.Sql {
  return Prisma.sql`(${date}::timestamptz AT TIME ZONE 'UTC')`
}

export function utcDate(date: Date): Prisma.Sql {
  return Prisma.sql`(${date}::timestamptz AT TIME ZONE 'UTC')::date`
}
