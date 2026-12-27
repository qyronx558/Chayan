import type { VacancyRow } from "@/lib/jobs/vacancies"

export function VacancyTable({ rows }: { rows: VacancyRow[] }) {
  const hasCategory = rows.some((row) => row.category)
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead className="text-sm text-muted-foreground">
          <tr className="border-b border-[var(--cj-border)]">
            <th scope="col" className="py-2 pr-4 font-sans font-medium">Post</th>
            {hasCategory && <th scope="col" className="py-2 pr-4 font-sans font-medium">Category</th>}
            <th scope="col" className="py-2 text-right font-sans font-medium">Vacancies</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.post}|${row.category ?? ""}`} className="border-b border-[var(--cj-border)] last:border-b-0">
              <td className="break-words py-2.5 pr-4 text-foreground">{row.post}</td>
              {hasCategory && <td className="py-2.5 pr-4 text-muted-foreground">{row.category ?? "All"}</td>}
              <td className="py-2.5 text-right font-semibold tabular-nums text-foreground">{row.count.toLocaleString("en-IN")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
