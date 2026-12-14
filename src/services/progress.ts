import type { Stage } from '@/types'

/** Overall progress = Σ(stage weight × completion) / 100 */
export function weightedProgress(stages: Stage[], published = false) {
  const total = stages.reduce((a, s) => a + s.weight * (published ? s.publishedCompletion : s.completion), 0)
  return Math.round((total / 100) * 10) / 10
}
export const totalWeight = (stages: { weight: number }[]) => Math.round(stages.reduce((a, s) => a + s.weight, 0) * 100) / 100
export const weightsValid = (stages: { weight: number }[]) => totalWeight(stages) === 100
export function currentStage(stages: Stage[], published = false) {
  const sorted = [...stages].sort((a, b) => a.order - b.order)
  const done = (s: Stage) => (published ? s.publishedCompletion : s.completion)
  return sorted.find((s) => done(s) > 0 && done(s) < 100) ?? sorted.find((s) => done(s) < 100) ?? sorted[sorted.length - 1]
}
