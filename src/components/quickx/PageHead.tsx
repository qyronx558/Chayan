import { Crumbs, type Crumb } from "./Crumbs"

interface PageHeadProps {
  title: string
  text?: string | null
  trail: Crumb[]
}

export function PageHead({ title, text, trail }: PageHeadProps) {
  return (
    <header className="qx-page-head">
      <Crumbs trail={trail} />
      <h1>{title}</h1>
      {text && <p>{text}</p>}
    </header>
  )
}
