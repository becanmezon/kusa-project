import type { Shift } from '../types'

export interface SlotNames {
  /** シフト表どおりの担当 */
  regular: string[]
  /** 「私がやります」で入った人（いなければ null） */
  volunteer: string | null
}

/** その日・その枠の担当（シフト表の人と「私がやります」の人を分けて返す） */
export function slotNames(shift: Shift | null | undefined, slot: 'morning' | 'evening'): SlotNames {
  if (!shift) return { regular: [], volunteer: null }
  const all = (slot === 'morning' ? shift.morning_names : shift.evening_names) ?? []
  const volunteer = (slot === 'morning' ? shift.morning_volunteer : shift.evening_volunteer) ?? null
  return { regular: volunteer ? all.filter(n => n !== volunteer) : all, volunteer }
}
