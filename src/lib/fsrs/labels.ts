import type { ReviewRating } from './engine'

export const RATING_LABELS: { value: ReviewRating; label: string; hint: string }[] = [
  { value: 'again', label: 'نسيتها', hint: 'لم أتذكر الإجابة' },
  { value: 'hard', label: 'صعبة', hint: 'تذكرتها بصعوبة' },
  { value: 'good', label: 'جيدة', hint: 'تذكرتها بجهد معقول' },
  { value: 'easy', label: 'سهلة', hint: 'تذكرتها فوراً' },
]
