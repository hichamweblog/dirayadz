import { Field, inputClass } from '#/components/ui/primitives'
import { ALGERIAN_WILAYAS, getCommunesForWilaya } from '../data/algerian-administrative-divisions'
import type { DeliveryInput } from '../logic/order'

export default function DeliveryFields({
  value: d,
  update,
}: {
  value: DeliveryInput
  update: (next: DeliveryInput) => void
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="الاسم الكامل">
        <input
          required
          autoComplete="name"
          name="fullName"
          className={inputClass}
          value={d.fullName}
          onChange={(e) => update({ ...d, fullName: e.target.value })}
        />
      </Field>
      <Field label="رقم الهاتف" hint="مثال: 0551234567">
        <input
          required
          type="tel"
          autoComplete="tel"
          name="phone"
          dir="ltr"
          className={inputClass}
          value={d.phone}
          onChange={(e) => update({ ...d, phone: e.target.value })}
        />
      </Field>
      <Field label="الولاية">
        <select
          required
          name="wilaya"
          className={inputClass}
          value={d.wilaya}
          onChange={(e) => update({ ...d, wilaya: e.target.value, commune: '' })}
        >
          <option value="">اختر الولاية</option>
          {ALGERIAN_WILAYAS.map((w) => (
            <option key={w.id}>{w.name}</option>
          ))}
        </select>
      </Field>
      <Field label="البلدية">
        <select
          required
          name="commune"
          disabled={!d.wilaya}
          className={inputClass}
          value={d.commune}
          onChange={(e) => update({ ...d, commune: e.target.value })}
        >
          <option value="">اختر البلدية</option>
          {getCommunesForWilaya(d.wilaya).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <Field label="نوع التوصيل">
        <select
          className={inputClass}
          value={d.deliveryType}
          onChange={(e) =>
            update({
              ...d,
              deliveryType: e.target.value === 'home' ? 'home' : 'office',
              address: '',
            })
          }
        >
          <option value="office">مكتب التوصيل</option>
          <option value="home">إلى المنزل</option>
        </select>
      </Field>
      {d.deliveryType === 'home' && (
        <Field label="عنوان المنزل">
          <input
            required
            name="address"
            autoComplete="street-address"
            className={inputClass}
            value={d.address}
            onChange={(e) => update({ ...d, address: e.target.value })}
          />
        </Field>
      )}
    </div>
  )
}
