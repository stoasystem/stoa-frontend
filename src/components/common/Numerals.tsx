/*
 * 卡 137：句子里的数字改用等宽数字样式，与文字分开着色。
 * 译文不动，只把其中的数字段包进 t-number；样式见 index.css 的 t-* 类，只在天空里有值。
 */
import type { ReactNode } from 'react'

const DIGITS = /(\d+)/

export function Numerals({ children, numberClassName = 't-number text-type-primary' }: { children: string; numberClassName?: string }) {
  const parts = children.split(DIGITS)
  const out: ReactNode[] = parts.map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} className={numberClassName} data-numeral>
        {part}
      </span>
    ) : (
      part
    ),
  )
  // 读屏与按文字查找都读整句，拆开着色的只给眼睛看
  return (
    <>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">{out}</span>
    </>
  )
}

/** 一个进度分数：完成数金色，分母与单位弱色小一号。 */
export function Fraction({ done, total, unit, className = 't-number' }: { done: number; total: number; unit?: string; className?: string }) {
  return (
    <span className={className} data-fraction>
      <span className={done > 0 ? 't-num-done' : undefined}>{done}</span>
      <span className="t-num-of">
        {' / '}
        {total}
        {unit ? ` ${unit}` : null}
      </span>
    </span>
  )
}
