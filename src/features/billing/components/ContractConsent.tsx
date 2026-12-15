import { Link } from '@tanstack/react-router'
import { CONTRACT_SUMMARY_AR } from '../logic/order'

export function ContractConsent({
  accepted,
  onChange,
}: {
  accepted: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <div className="text-base leading-7">
      <label className="flex min-h-12 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          required
          checked={accepted}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-1 size-5 shrink-0 accent-primary"
        />
        {CONTRACT_SUMMARY_AR}
      </label>
      <Link
        to="/terms"
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-12 items-center text-link underline"
      >
        اقرأ شروط الاشتراك
      </Link>
    </div>
  )
}
