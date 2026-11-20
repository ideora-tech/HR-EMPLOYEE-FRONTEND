'use client'

import { useState, useEffect, useCallback } from 'react'
import JamPicker from '@/components/shared/JamPicker'
import {
    Button,
    Card,
    FormItem,
    Input,
    Select,
    Switcher,
} from '@/components/ui'
import { HiArrowLeft } from 'react-icons/hi'
import CoachService from '@/services/kursus/coach.service'
import KelasService from '@/services/kursus/kelas.service'
import KategoriUmurService from '@/services/kursus/kategori-umur.service'
import PaketService from '@/services/kursus/paket.service'
import type {
    IJadwalKelas,
    ICreateJadwalKelas,
    IUpdateJadwalKelas,
} from '@/@types/kursus.types'
import type { MultiValue } from 'react-select'

/* ─── option types ─────────────────────────────────────── */

type PaketOption = { value: string; label: string }
type KelasOption = { value: string; label: string; idPaket: string | null }
type KaryawanOption = { value: string; label: string }
type KategoriOption = { value: string; label: string; idPaket: string | null }
/** Baris kategori umur yang dipakai sebagai jembatan paket ↔ kelas
 *  (kursus_kelas.id_paket umumnya kosong; relasi nyata ada di kategori umur). */
type KategoriRow = { id_kategori_umur: string; id_kelas: string; id_paket: string | null }
type HariOption = { value: string; label: string }

/* ─── constants ────────────────────────────────────────── */

const HARI_OPTIONS: HariOption[] = [
    { value: 'Senin', label: 'Senin' },
    { value: 'Selasa', label: 'Selasa' },
    { value: 'Rabu', label: 'Rabu' },
    { value: 'Kamis', label: 'Kamis' },
    { value: 'Jumat', label: 'Jumat' },
    { value: 'Sabtu', label: 'Sabtu' },
    { value: 'Minggu', label: 'Minggu' },
]

/* ─── props & state ────────────────────────────────────── */

export interface JadwalFormPageProps {
    editData?: IJadwalKelas | null
    submitting?: boolean
    onSubmit: (payload: ICreateJadwalKelas[] | IUpdateJadwalKelas) => void
    onCancel: () => void
}

interface FormState {
    id_paket: string
    id_kelas: string
    id_karyawan: string
    id_kategori_umur: string
    hari: string
    hariList: string[]
    jam_mulai: string
    jam_selesai: string
    kuota: string
    deskripsi: string
    aktif: boolean
}

const INITIAL_STATE: FormState = {
    id_paket: '',
    id_kelas: '',
    id_karyawan: '',
    id_kategori_umur: '',
    hari: '',
    hariList: [],
    jam_mulai: '08:00',
    jam_selesai: '09:00',
    kuota: '1',
    deskripsi: '',
    aktif: true,
}

/* ─── component ────────────────────────────────────────── */

const JadwalFormPage = ({
    editData,
    submitting = false,
    onSubmit,
    onCancel,
}: JadwalFormPageProps) => {
    const [form, setForm] = useState<FormState>(INITIAL_STATE)
    const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({})

    const [paketOptions, setPaketOptions] = useState<PaketOption[]>([])
    const [kelasOptions, setKelasOptions] = useState<KelasOption[]>([])
    const [karyawanOptions, setKaryawanOptions] = useState<KaryawanOption[]>([])
    const [kategoriOptions, setKategoriOptions] = useState<KategoriOption[]>([])
    const [kategoriAll, setKategoriAll] = useState<KategoriRow[]>([])
    const [loadingDropdowns, setLoadingDropdowns] = useState(false)

    /** Kelas yang punya kategori umur (atau penanda langsung) untuk paket tertentu. */
    const kelasIdsUntukPaket = useCallback(
        (idPaket: string): Set<string> => {
            const ids = new Set<string>()
            kategoriAll.forEach((k) => { if (k.id_paket === idPaket) ids.add(k.id_kelas) })
            kelasOptions.forEach((o) => { if (o.idPaket === idPaket) ids.add(o.value) })
            return ids
        },
        [kategoriAll, kelasOptions],
    )

    const isEdit = !!editData

    /* ─── load all dropdowns on mount ─────────────── */
    const loadDropdowns = useCallback(async () => {
        setLoadingDropdowns(true)
        try {
            const [kelasRes, karyawanRes, paketRes, kategoriRes] = await Promise.all([
                KelasService.getAll({ aktif: 1, limit: 200 }),
                CoachService.getAll({ aktif: 1, limit: 200 }),
                PaketService.getAll({ aktif: 1, limit: 200 }),
                KategoriUmurService.getAll({ aktif: 1, limit: 500 }),
            ])
            if (kategoriRes.success)
                setKategoriAll(
                    kategoriRes.data.map((k) => ({
                        id_kategori_umur: k.id_kategori_umur,
                        id_kelas: k.id_kelas,
                        id_paket: k.id_paket ?? null,
                    })),
                )
            if (kelasRes.success)
                setKelasOptions(
                    kelasRes.data.map((k) => ({
                        value: k.id_kelas,
                        label: k.nama_kelas,
                        idPaket: k.id_paket ?? null,
                    })),
                )
            if (karyawanRes.success)
                setKaryawanOptions(karyawanRes.data.map((k) => ({ value: k.id_karyawan, label: k.nama_karyawan })))
            if (paketRes.success)
                setPaketOptions(paketRes.data.map((p) => ({ value: p.id_paket, label: p.nama_paket })))
        } catch {
            // silently ignore
        } finally {
            setLoadingDropdowns(false)
        }
    }, [])

    /* ─── load kategori umur by kelas ─────────────────── */
    const loadKategori = useCallback(async (idKelas: string) => {
        if (!idKelas) { setKategoriOptions([]); return }
        try {
            const res = await KategoriUmurService.getByKelas(idKelas)
            if (res.success)
                setKategoriOptions(
                    res.data.map((k) => ({
                        value: k.id_kategori_umur,
                        label: k.nama_kategori_umur,
                        idPaket: k.id_paket ?? null,
                    })),
                )
        } catch {
            setKategoriOptions([])
        }
    }, [])

    useEffect(() => { loadDropdowns() }, [loadDropdowns])

    /* ─── populate form when editing ──────────────────── */
    useEffect(() => {
        if (editData) {
            loadKategori(editData.id_kelas)
            setForm({
                id_paket: '',
                id_kelas: editData.id_kelas,
                id_karyawan: editData.id_karyawan ?? '',
                id_kategori_umur: editData.id_kategori_umur,
                hari: editData.hari,
                hariList: [],
                jam_mulai: editData.jam_mulai,
                jam_selesai: editData.jam_selesai,
                kuota: String(editData.kuota),
                deskripsi: editData.deskripsi ?? '',
                aktif: editData.aktif === 1,
            })
        } else {
            setForm(INITIAL_STATE)
            setKategoriOptions([])
        }
        setErrors({})
    }, [editData, loadKategori])

    /* ─── prefill paket from the kelas being edited (dropdowns load async) ── */
    useEffect(() => {
        if (!editData) return
        // Paket diambil dari kategori umur jadwal (relasi nyata), cadangan: penanda di kelas.
        const dariKategori = kategoriAll.find((k) => k.id_kategori_umur === editData.id_kategori_umur)?.id_paket
        const dariKelas = kelasOptions.find((o) => o.value === editData.id_kelas)?.idPaket
        const idPaket = dariKategori ?? dariKelas
        if (!idPaket) return
        setForm((p) => (p.id_paket === '' ? { ...p, id_paket: idPaket } : p))
    }, [editData, kelasOptions, kategoriAll])

    const handleKelasChange = (idKelas: string) => {
        setForm((p) => ({ ...p, id_kelas: idKelas, id_kategori_umur: '' }))
        loadKategori(idKelas)
    }

    const handlePaketChange = (opt: PaketOption | null) => {
        const newPaket = opt ? opt.value : ''
        const kelasBelongsToNewPaket =
            !newPaket || !form.id_kelas || kelasIdsUntukPaket(newPaket).has(form.id_kelas)

        if (!kelasBelongsToNewPaket) {
            setForm((p) => ({
                ...p,
                id_paket: newPaket,
                id_kelas: '',
                id_kategori_umur: '',
            }))
            setKategoriOptions([])
        } else {
            setForm((p) => ({ ...p, id_paket: newPaket }))
        }
    }

    /* ─── validation ───────────────────────────────────── */
    const validate = (): boolean => {
        const e: Partial<Record<keyof FormState, string>> = {}
        if (!form.id_kelas) e.id_kelas = 'Kelas wajib dipilih'
        if (!form.id_kategori_umur) e.id_kategori_umur = 'Kategori umur wajib dipilih'
        if (isEdit) {
            if (!form.hari) e.hari = 'Hari wajib dipilih'
        } else {
            if (form.hariList.length === 0) e.hariList = 'Pilih minimal satu hari'
        }
        if (!form.jam_mulai) e.jam_mulai = 'Jam mulai wajib diisi'
        if (!form.jam_selesai) e.jam_selesai = 'Jam selesai wajib diisi'
        if (!form.kuota || Number(form.kuota) < 1)
            e.kuota = 'Kuota minimal 1'
        setErrors(e)
        return Object.keys(e).length === 0
    }

    /* ─── submit ───────────────────────────────────────── */
    const handleSubmit = () => {
        if (!validate()) return
        const base = {
            id_kelas: form.id_kelas,
            id_karyawan: form.id_karyawan || null, // null = tanpa coach (backend menormalkan ke NULL & mengosongkan nama)
            id_kategori_umur: form.id_kategori_umur,
            jam_mulai: form.jam_mulai,
            jam_selesai: form.jam_selesai,
            kuota: Number(form.kuota),
            deskripsi: form.deskripsi.trim() || undefined,
        }
        if (isEdit) {
            onSubmit({ ...base, hari: form.hari, aktif: form.aktif ? 1 : 0 } as IUpdateJadwalKelas)
        } else {
            // urutkan Senin → Minggu, bukan urutan klik pengguna
            const selectedHari = HARI_OPTIONS.filter((o) => form.hariList.includes(o.value)).map(
                (o) => o.value,
            )
            const payloads: ICreateJadwalKelas[] = selectedHari.map(
                (hari) => ({ ...base, hari }) as ICreateJadwalKelas,
            )
            onSubmit(payloads)
        }
    }

    return (
        <form
            className="flex flex-col gap-6"
            onSubmit={(e) => {
                e.preventDefault()
                handleSubmit()
            }}
        >
            {/* Page header */}
            <div className="flex items-center gap-3">
                <button
                    type="button"
                    onClick={onCancel}
                    className="flex items-center justify-center w-8 h-8 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 transition-colors"
                >
                    <HiArrowLeft className="text-xl" />
                </button>
                <div>
                    <h3 className="font-bold">
                        {isEdit ? 'Edit Jadwal Kelas' : 'Tambah Jadwal Kelas'}
                    </h3>
                    <p className="text-gray-500 text-sm mt-0.5">
                        {isEdit
                            ? 'Ubah informasi jadwal kelas yang sudah ada'
                            : 'Buat jadwal kelas baru untuk program kursus'}
                    </p>
                </div>
            </div>

            <Card>
                <div className="flex flex-col gap-1">
                    {/* Section: Info Kelas */}
                    <div>
                        <div className="mb-3">
                            <h5 className="font-semibold">Info Kelas</h5>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                            <FormItem label="Paket">
                                <Select<PaketOption>
                                    placeholder="— Semua Paket —"
                                    options={paketOptions}
                                    isLoading={loadingDropdowns}
                                    isClearable
                                    value={paketOptions.find((o) => o.value === form.id_paket) ?? null}
                                    onChange={(opt) => handlePaketChange(opt as PaketOption | null)}
                                />
                            </FormItem>

                            <FormItem
                                label="Kelas"
                                asterisk
                                invalid={!!errors.id_kelas}
                                errorMessage={errors.id_kelas}
                            >
                                <Select<KelasOption>
                                    placeholder="— Pilih Kelas —"
                                    options={
                                        form.id_paket
                                            ? kelasOptions.filter((o) => kelasIdsUntukPaket(form.id_paket).has(o.value))
                                            : kelasOptions
                                    }
                                    isLoading={loadingDropdowns}
                                    value={kelasOptions.find((o) => o.value === form.id_kelas) ?? null}
                                    onChange={(opt) => handleKelasChange((opt as KelasOption).value)}
                                />
                            </FormItem>

                            <FormItem
                                label="Coach Utama (opsional)"
                                invalid={!!errors.id_karyawan}
                                errorMessage={errors.id_karyawan}
                            >
                                <Select<KaryawanOption>
                                    placeholder="— Tanpa Coach Utama —"
                                    options={karyawanOptions}
                                    isLoading={loadingDropdowns}
                                    isClearable
                                    value={karyawanOptions.find((o) => o.value === form.id_karyawan) ?? null}
                                    onChange={(opt) => setForm((p) => ({ ...p, id_karyawan: (opt as KaryawanOption | null)?.value ?? '' }))}
                                />
                            </FormItem>

                            <FormItem
                                label="Kategori Umur"
                                asterisk
                                invalid={!!errors.id_kategori_umur}
                                errorMessage={errors.id_kategori_umur}
                            >
                                <Select<KategoriOption>
                                    placeholder={form.id_kelas ? '— Pilih Kategori Umur —' : 'Pilih kelas dahulu'}
                                    options={
                                        form.id_paket
                                            ? kategoriOptions.filter((o) => o.idPaket === form.id_paket || o.idPaket === null)
                                            : kategoriOptions
                                    }
                                    isDisabled={!form.id_kelas}
                                    value={kategoriOptions.find((o) => o.value === form.id_kategori_umur) ?? null}
                                    onChange={(opt) => setForm((p) => ({ ...p, id_kategori_umur: (opt as KategoriOption).value }))}
                                />
                            </FormItem>
                        </div>
                    </div>

                    <div className="border-t border-gray-100 dark:border-gray-700" />

                    {/* Section: Jadwal Pelaksanaan */}
                    <div>
                        <div className="mb-3">
                            <h5 className="font-semibold">Jadwal Pelaksanaan</h5>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                            {isEdit ? (
                                <FormItem
                                    label="Hari"
                                    asterisk
                                    invalid={!!errors.hari}
                                    errorMessage={errors.hari}
                                >
                                    <Select<HariOption>
                                        placeholder="— Pilih Hari —"
                                        options={HARI_OPTIONS}
                                        value={HARI_OPTIONS.find((o) => o.value === form.hari) ?? null}
                                        onChange={(opt) => setForm((p) => ({ ...p, hari: (opt as HariOption).value }))}
                                    />
                                </FormItem>
                            ) : (
                                <FormItem
                                    label="Hari"
                                    asterisk
                                    invalid={!!errors.hariList}
                                    errorMessage={errors.hariList}
                                    extra={
                                        <span className="inline-flex items-center gap-2 ltr:ml-2 rtl:mr-2 normal-case font-normal">
                                            <button
                                                type="button"
                                                className="text-xs text-primary hover:underline"
                                                onClick={() =>
                                                    setForm((p) => ({
                                                        ...p,
                                                        hariList: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'],
                                                    }))
                                                }
                                            >
                                                Senin–Jumat
                                            </button>
                                            <button
                                                type="button"
                                                className="text-xs text-primary hover:underline"
                                                onClick={() =>
                                                    setForm((p) => ({
                                                        ...p,
                                                        hariList: HARI_OPTIONS.map((o) => o.value),
                                                    }))
                                                }
                                            >
                                                Semua hari
                                            </button>
                                        </span>
                                    }
                                >
                                    <Select<HariOption, true>
                                        isMulti
                                        placeholder="— Pilih Hari —"
                                        options={HARI_OPTIONS}
                                        value={HARI_OPTIONS.filter((o) => form.hariList.includes(o.value))}
                                        onChange={(opts) =>
                                            setForm((p) => ({
                                                ...p,
                                                hariList: (opts as MultiValue<HariOption>).map((o) => o.value),
                                            }))
                                        }
                                    />
                                </FormItem>
                            )}

                            <FormItem
                                label="Kuota"
                                asterisk
                                invalid={!!errors.kuota}
                                errorMessage={errors.kuota}
                            >
                                <Input
                                    type="number"
                                    min={1}
                                    placeholder="contoh: 8"
                                    value={form.kuota}
                                    invalid={!!errors.kuota}
                                    onChange={(e) => setForm((p) => ({ ...p, kuota: e.target.value }))}
                                />
                            </FormItem>

                            <FormItem
                                label="Jam Mulai"
                                asterisk
                                invalid={!!errors.jam_mulai}
                                errorMessage={errors.jam_mulai}
                            >
                                <JamPicker
                                    value={form.jam_mulai}
                                    placeholder="08:00"
                                    invalid={!!errors.jam_mulai}
                                    onChange={(v) => setForm((p) => ({ ...p, jam_mulai: v }))}
                                />
                            </FormItem>

                            <FormItem
                                label="Jam Selesai"
                                asterisk
                                invalid={!!errors.jam_selesai}
                                errorMessage={errors.jam_selesai}
                            >
                                <JamPicker
                                    value={form.jam_selesai}
                                    placeholder="09:00"
                                    invalid={!!errors.jam_selesai}
                                    onChange={(v) => setForm((p) => ({ ...p, jam_selesai: v }))}
                                />
                            </FormItem>
                        </div>
                    </div>

                    <div className="border-t border-gray-100 dark:border-gray-700" />

                    {/* Section: Deskripsi */}
                    <div>
                        <div className="mb-3">
                            <h5 className="font-semibold">Keterangan</h5>
                        </div>
                        <FormItem label="Deskripsi">
                            <Input
                                textArea
                                rows={3}
                                placeholder="Catatan tambahan (opsional)"
                                value={form.deskripsi}
                                onChange={(e) => setForm((p) => ({ ...p, deskripsi: e.target.value }))}
                            />
                        </FormItem>
                    </div>

                    {isEdit && (
                        <>
                            <div className="border-t border-gray-100 dark:border-gray-700" />

                            {/* Section: Status */}
                            <div>
                                <div className="mb-3">
                                    <h5 className="font-semibold">Status</h5>
                                    <p className="text-gray-500 text-sm mt-0.5">
                                        Aktifkan atau nonaktifkan jadwal kelas ini
                                    </p>
                                </div>
                                <div className="flex items-center gap-4 p-4 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-700">
                                    <Switcher
                                        checked={form.aktif}
                                        onChange={(val) => setForm((p) => ({ ...p, aktif: val }))}
                                    />
                                    <div>
                                        <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                            {form.aktif ? 'Aktif' : 'Nonaktif'}
                                        </p>
                                        <p className="text-xs text-gray-400 mt-0.5">
                                            {form.aktif
                                                ? 'Jadwal kelas tersedia untuk pendaftaran'
                                                : 'Jadwal kelas tidak aktif di sistem'}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </>
                    )}

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-4 mt-6">
                        <Button
                            type="button"
                            variant="default"
                            onClick={onCancel}
                            disabled={submitting}
                        >
                            Batal
                        </Button>
                        <Button type="submit" variant="solid" customColorClass={() => 'bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 text-white border-emerald-500'} loading={submitting}>
                            {isEdit ? 'Simpan Perubahan' : 'Tambah Jadwal'}
                        </Button>
                    </div>
                </div>
            </Card>
        </form>
    )
}

export default JadwalFormPage
