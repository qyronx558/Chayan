"use client"

import { memo, useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react"
import { TriangleAlert } from "lucide-react"
import { placeTyped } from "@/lib/tools/typing-session"

const MOVES_CARET = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"])

type LetterState = "todo" | "typed" | "right" | "wrong" | "missed" | "extra"

function letterState(expected: string | undefined, typed: string | undefined, isLeft: boolean, showMistakes: boolean): LetterState {
  if (typed === undefined) return isLeft && showMistakes ? "missed" : isLeft ? "typed" : "todo"
  if (!showMistakes) return expected === undefined ? "extra" : "typed"
  if (expected === undefined) return "extra"
  return expected === typed ? "right" : "wrong"
}

/** One word. `typed` is null until the typist reaches it. */
const Word = memo(function Word({ word, typed, isCurrent, showMistakes }: { word: string; typed: string | null; isCurrent: boolean; showMistakes: boolean }) {
  const letters = Math.max(word.length, typed?.length ?? 0)
  const isLeft = typed !== null && !isCurrent
  return (
    <span className="typing-word" data-current={isCurrent || undefined}>
      {Array.from({ length: letters }, (_, i) => (
        <span key={i} data-letter={letterState(word[i], typed?.[i], isLeft, showMistakes)} data-caret={(isCurrent && typed?.length === i) || undefined}>
          {word[i] ?? typed?.[i]}
        </span>
      ))}
      {isCurrent && typed!.length >= word.length && <span data-caret>{"\u200b"}</span>}
    </span>
  )
})

interface TypingAreaProps {
  words: string[]
  text: string
  showMistakes: boolean
  inputRef: RefObject<HTMLTextAreaElement | null>
  onInput: (value: string) => void
  onRestart: () => void
}

/** The passage is the place to type: a see-through text box lies over it. */
export function TypingArea({ words, text, showMistakes, inputRef, onInput, onRestart }: TypingAreaProps) {
  const [isFocused, setIsFocused] = useState(false)
  const [isCapsOn, setIsCapsOn] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const typed = placeTyped(words, text)
  const position = typed.length - 1

  useEffect(() => {
    const box = boxRef.current
    const current = box?.querySelector<HTMLElement>("[data-current]")
    // The line being typed stays second from the top.
    if (box && current) box.scrollTop = current.offsetTop - current.offsetHeight
  }, [position, words])

  function onKeyDown(event: KeyboardEvent) {
    setIsCapsOn(event.getModifierState("CapsLock"))
    if (event.key === "Escape") onRestart()
    if (MOVES_CARET.has(event.key)) event.preventDefault()
  }

  return (
    <div>
      <div className="typing-area" data-focused={isFocused || undefined}>
        <p role="region" aria-label="Passage to type" className="sr-only">
          {words.join(" ")}
        </p>
        <div ref={boxRef} className="typing-lines" aria-hidden>
          {words.map((word, index) => (
            <Word key={index} word={word} typed={index <= position ? typed[index] : null} isCurrent={index === position} showMistakes={showMistakes} />
          ))}
        </div>
        <textarea
          ref={inputRef}
          aria-label="Type the passage here"
          value={text}
          onChange={(event) => onInput(event.target.value)}
          onSelect={({ currentTarget: box }) => box.selectionStart !== box.value.length && box.setSelectionRange(box.value.length, box.value.length)}
          onKeyDown={onKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onPaste={(event) => event.preventDefault()}
          onDrop={(event) => event.preventDefault()}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
        />
        {!isFocused && <p className="typing-start">{text ? "Click here to go on" : "Click here and start typing"}</p>}
      </div>
      <p className="mt-2 flex min-h-6 items-center gap-1.5 text-sm font-medium text-ap-warn" role="status">
        {isCapsOn && isFocused && (
          <>
            <TriangleAlert className="h-4 w-4" aria-hidden />
            Caps Lock is on
          </>
        )}
      </p>
    </div>
  )
}
