'use client'

import { useEffect, useRef, useState } from 'react'
import {
    useFloating,
    autoUpdate,
    offset,
    flip,
    shift,
    useDismiss,
    useRole,
    useInteractions,
} from '@floating-ui/react'
import classNames from 'classnames'
import { HiOutlineClock } from 'react-icons/hi'
import { Input } from '@/components/ui'

const dua = (n: number) => String(n).padStart(2, '0')

/**
 * Rapikan ketikan jam: '8:30' / '08.30' / '0830' / '830' → '08:30'; '' → ''; tak valid → null.
 * Sama dengan `normalisasiJam` di MTDS platform.
 */
export function normalisasiJam(mentah: string): string | null {
    const bersih = mentah.trim()
    if (bersih === '') return ''
    const cocok = /^(?:([01]?\d|2[0-3])[:.]([0-5]\d)|([01]?\d|2[0-3])([0-5]\d))$/.exec(bersih)
    if (!cocok) return null
    const jam = cocok[1] ?? cocok[3]
    const menit = cocok[2] ?? cocok[4]
    return `${dua(Number(jam))}:${menit}`
}

export interface JamPickerProps {
    /** Jam 'HH:mm'; string kosong = belum diisi. */
    value: string | null | undefined
    /** Mengirim 'HH:mm', atau '' bila dikosongkan. Ketikan yang belum lengkap tidak dikirim. */
    onChange: (jam: string) => void
    placeholder?: string
    /** Jarak pilihan menit di dropdown (default 5 menit). Ketikan manual tetap bebas. */
    langkahMenit?: number
    disabled?: boolean
    invalid?: boolean
    size?: 'sm' | 'md' | 'lg'
    className?: string
}

/**
 * Input jam yang bisa diketik (HH:mm) atau dipilih dari dropdown dua kolom — Jam & Menit —
 * plus tombol "Sekarang". Pola sama dengan `time-input.svelte` di MTDS platform; panel memakai
 * gaya `.picker` / `.picker-panel` template supaya serasi dengan DatePicker.
 */
export default function JamPicker({
    value,
    onChange,
    placeholder = '08:00',
    langkahMenit = 5,
    disabled = false,
    invalid = false,
    size,
    className,
}: JamPickerProps) {
    const mentah = value ?? ''
    const nilai = /^\d{2}:\d{2}:\d{2}$/.test(mentah) ? mentah.slice(0, 5) : mentah
    const [teks, setTeks] = useState(nilai)
    const [open, setOpen] = useState(false)
    const kolomJam = useRef<HTMLDivElement>(null)
    const kolomMenit = useRef<HTMLDivElement>(null)

    // Nilai dari luar berubah (mis. form di-reset / data edit dimuat) → tampilkan.
    useEffect(() => {
        if (normalisasiJam(teks) !== nilai && !(nilai === '' && normalisasiJam(teks) === null)) {
            setTeks(nilai)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nilai])

    const jamTerpilih = nilai.length === 5 ? nilai.slice(0, 2) : ''
    const menitTerpilih = nilai.length === 5 ? nilai.slice(3, 5) : ''
    const daftarJam = Array.from({ length: 24 }, (_, i) => dua(i))
    const langkah = Math.min(Math.max(1, Math.round(langkahMenit)), 30)
    const daftarMenit: string[] = []
    for (let m = 0; m < 60; m += langkah) daftarMenit.push(dua(m))
    if (menitTerpilih && !daftarMenit.includes(menitTerpilih)) {
        daftarMenit.push(menitTerpilih)
        daftarMenit.sort()
    }

    const { refs, floatingStyles, context } = useFloating({
        open,
        onOpenChange: setOpen,
        placement: 'bottom-end',
        middleware: [offset(8), flip(), shift({ padding: 8 })],
        whileElementsMounted: autoUpdate,
    })
    const dismiss = useDismiss(context)
    const role = useRole(context, { role: 'dialog' })
    const { getReferenceProps, getFloatingProps } = useInteractions([dismiss, role])

    // Saat dibuka, gulir tiap kolom supaya pilihan yang aktif ada di tengah.
    useEffect(() => {
        if (!open) return
        const id = requestAnimationFrame(() => {
            for (const kolom of [kolomJam.current, kolomMenit.current]) {
                const target = kolom?.querySelector<HTMLElement>('[data-terpilih]')
                if (kolom && target) {
                    kolom.scrollTop = target.offsetTop - kolom.clientHeight / 2 + target.clientHeight / 2
                }
            }
        })
        return () => cancelAnimationFrame(id)
    }, [open])

    const terapkan = (baru: string) => {
        setTeks(baru)
        if (baru !== nilai) onChange(baru)
    }

    const ketik = (mentah: string) => {
        setTeks(mentah)
        const baru = normalisasiJam(mentah)
        if (baru !== null && baru !== nilai) onChange(baru)
    }

    const sekarang = () => {
        const d = new Date()
        terapkan(`${dua(d.getHours())}:${dua(d.getMinutes())}`)
        setOpen(false)
    }

    const sel =
        'flex h-8 w-full items-center justify-center rounded-lg text-sm tabular-nums transition-colors hover:bg-gray-100 dark:hover:bg-gray-800'
    const selTerpilih = 'bg-primary font-semibold text-white hover:bg-primary dark:hover:bg-primary'

    return (
        <div ref={refs.setReference} className="relative" {...getReferenceProps()}>
            <Input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={5}
                placeholder={placeholder}
                disabled={disabled}
                invalid={invalid}
                size={size}
                className={classNames('tabular-nums', className)}
                value={teks}
                onChange={(e) => ketik(e.target.value)}
                onBlur={() => {
                    const rapi = normalisasiJam(teks)
                    if (rapi) setTeks(rapi)
                }}
                suffix={
                    <button
                        type="button"
                        aria-label="Pilih jam"
                        disabled={disabled}
                        onClick={() => setOpen((o) => !o)}
                        className={classNames(
                            'inline-flex items-center justify-center rounded-lg p-1 text-lg transition-colors',
                            open ? 'text-primary' : 'text-gray-400 hover:text-gray-700 dark:hover:text-gray-100',
                        )}
                    >
                        <HiOutlineClock />
                    </button>
                }
            />
            {open && (
                <div ref={refs.setFloating} className="picker" style={floatingStyles} {...getFloatingProps()}>
                    <div className="picker-panel !p-2 w-48">
                        <div className="grid grid-cols-2 gap-2">
                            <div className="min-w-0">
                                <p className="mb-1 text-center text-xs font-semibold text-gray-400">Jam</p>
                                <div ref={kolomJam} className="max-h-56 overflow-y-auto pr-1 space-y-0.5">
                                    {daftarJam.map((jam) => (
                                        <button
                                            key={jam}
                                            type="button"
                                            aria-pressed={jam === jamTerpilih}
                                            data-terpilih={jam === jamTerpilih ? '' : undefined}
                                            className={classNames(sel, jam === jamTerpilih && selTerpilih)}
                                            onClick={() => terapkan(`${jam}:${menitTerpilih || '00'}`)}
                                        >
                                            {jam}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="min-w-0">
                                <p className="mb-1 text-center text-xs font-semibold text-gray-400">Menit</p>
                                <div ref={kolomMenit} className="max-h-56 overflow-y-auto pr-1 space-y-0.5">
                                    {daftarMenit.map((menit) => (
                                        <button
                                            key={menit}
                                            type="button"
                                            aria-pressed={menit === menitTerpilih}
                                            data-terpilih={menit === menitTerpilih ? '' : undefined}
                                            className={classNames(sel, menit === menitTerpilih && selTerpilih)}
                                            onClick={() => {
                                                terapkan(`${jamTerpilih || '00'}:${menit}`)
                                                setOpen(false)
                                            }}
                                        >
                                            {menit}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                        <div className="mt-2 border-t border-gray-100 pt-2 dark:border-gray-700">
                            <button
                                type="button"
                                className="h-8 w-full rounded-lg px-2 text-sm font-semibold text-primary hover:bg-primary-subtle"
                                onClick={sekarang}
                            >
                                Sekarang
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
