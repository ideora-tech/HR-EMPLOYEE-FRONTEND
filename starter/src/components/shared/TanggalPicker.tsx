'use client'

import DatePicker from '@/components/ui/DatePicker'
import type { DatePickerProps } from '@/components/ui/DatePicker'

/** 'YYYY-MM-DD' (atau ISO yang diawali tanggal) → Date lokal tanpa geser zona waktu; kosong/tak valid → null. */
export function ymdKeDate(ymd: string | null | undefined): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? '')
    if (!m) return null
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    return Number.isNaN(d.getTime()) ? null : d
}

/** Date lokal → 'YYYY-MM-DD'; null → ''. */
export function dateKeYmd(d: Date | null): string {
    if (!d) return ''
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
}

export type TanggalPickerProps = Omit<DatePickerProps, 'value' | 'onChange'> & {
    /** Tanggal 'YYYY-MM-DD'; string kosong = belum dipilih. */
    value: string | null | undefined
    /** Mengirim 'YYYY-MM-DD', atau '' bila dikosongkan. */
    onChange: (ymd: string) => void
}

/**
 * DatePicker template untuk state tanggal berformat 'YYYY-MM-DD' — format yang sama
 * dengan yang dikirim ke backend, jadi form cukup mengganti `<Input type="date">`
 * tanpa mengubah logika simpan.
 */
export default function TanggalPicker({
    value,
    onChange,
    inputFormat = 'DD MMM YYYY',
    placeholder = 'Pilih tanggal',
    ...rest
}: TanggalPickerProps) {
    return (
        <DatePicker
            {...rest}
            inputFormat={inputFormat}
            placeholder={placeholder}
            value={ymdKeDate(value)}
            onChange={(d) => onChange(dateKeYmd(d))}
        />
    )
}
