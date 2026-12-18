import { useEffect, useState } from 'react'
import { Alert, Field, inputClass } from '#/components/ui/primitives'
import { ALGERIAN_WILAYAS } from '../data/algerian-administrative-divisions'
import { type DeliveryRateOption, lookupDeliveryFee } from '../logic/delivery-rates'
import type { DeliveryInput } from '../logic/order'
import { getDeliveryRatesFn, getDeliveryWilayasFn } from '../server/billing.fns'

export default function DeliveryFields({
  value: d,
  update,
  onFeeChange,
}: {
  value: DeliveryInput
  update: (next: DeliveryInput) => void
  onFeeChange: (fee: number | null) => void
}) {
  const [wilayas, setWilayas] = useState<{ id: number; name: string }[]>([])
  const [rates, setRates] = useState<DeliveryRateOption[]>([])
  const [wilayaError, setWilayaError] = useState('')
  const [ratesError, setRatesError] = useState('')
  const [loadingWilayas, setLoadingWilayas] = useState(true)
  const [loadingRates, setLoadingRates] = useState(false)

  useEffect(() => {
    let active = true
    getDeliveryWilayasFn()
      .then((response) => {
        if (!active) return
        if (!response.ok) {
          setWilayaError(response.message)
          return
        }
        setWilayas(response.data.wilayas)
      })
      .catch(() => {
        if (active) setWilayaError('تعذّر تحميل الولايات المدعومة. حاول تحديث الصفحة.')
      })
      .finally(() => {
        if (active) setLoadingWilayas(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    setRates([])
    setRatesError('')
    onFeeChange(null)
    if (!d.wilayaId) return

    setLoadingRates(true)
    getDeliveryRatesFn({ data: { wilayaId: Number(d.wilayaId) } })
      .then((response) => {
        if (!active) return
        if (!response.ok) {
          setRatesError(response.message)
          return
        }
        setRates(response.data.rates)
      })
      .catch(() => {
        if (active) setRatesError('تعذّر تحميل رسوم هذه الولاية. حاول إعادة اختيارها.')
      })
      .finally(() => {
        if (active) setLoadingRates(false)
      })
    return () => {
      active = false
    }
  }, [d.wilayaId, onFeeChange])

  function updateFee(nextCommuneId: string, deliveryType: 'home' | 'office') {
    onFeeChange(lookupDeliveryFee(rates, nextCommuneId, deliveryType))
  }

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
      <Field label="الولاية" hint="التوصيل متاح للولايات المدرجة في بيانات ياليدين.">
        <select
          required
          name="wilaya"
          className={inputClass}
          value={d.wilayaId}
          disabled={loadingWilayas || !!wilayaError}
          onChange={(e) => {
            update({ ...d, wilayaId: e.target.value, communeId: '' })
            onFeeChange(null)
          }}
        >
          <option value="">اختر الولاية</option>
          {wilayas.map((wilaya) => {
            const arabicName = ALGERIAN_WILAYAS.find((item) => item.id === wilaya.id)?.name
            return (
              <option key={wilaya.id} value={wilaya.id}>
                {arabicName ? `${arabicName} (${wilaya.name})` : wilaya.name}
              </option>
            )
          })}
        </select>
      </Field>
      <Field label="البلدية" hint="تظهر الأسماء كما تعتمدها ياليدين لتطابق بيانات الشحن.">
        <select
          required
          name="commune"
          dir="auto"
          disabled={!d.wilayaId || loadingRates || rates.length === 0}
          className={inputClass}
          value={d.communeId}
          onChange={(e) => {
            update({ ...d, communeId: e.target.value })
            updateFee(e.target.value, d.deliveryType)
          }}
        >
          <option value="">اختر البلدية</option>
          {rates.map((rate) => (
            <option key={rate.communeId} value={rate.communeId}>
              {rate.communeName}
            </option>
          ))}
        </select>
      </Field>
      {(loadingWilayas || loadingRates) && (
        <p role="status" className="text-base text-muted">
          جارٍ تحميل بيانات التوصيل…
        </p>
      )}
      {wilayaError && <Alert tone="danger">{wilayaError}</Alert>}
      {ratesError && <Alert tone="danger">{ratesError}</Alert>}
      <Field label="نوع التوصيل">
        <select
          className={inputClass}
          value={d.deliveryType}
          onChange={(e) => {
            const deliveryType = e.target.value === 'home' ? 'home' : 'office'
            update({
              ...d,
              deliveryType,
              address: '',
            })
            updateFee(d.communeId, deliveryType)
          }}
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
