'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { ColumnDef } from '@tanstack/react-table'
import { HiOutlineRefresh, HiOutlineDownload, HiOutlineSearch, HiOutlineX } from 'react-icons/hi'
import { useRouter } from 'next/navigation'
import { Card, Button, DatePicker, Dialog, Input } from '@/components/ui'
import { toast } from '@/components/ui/toast'
import Notification from '@/components/ui/Notification'
import DataTable from '@/components/shared/DataTable'
import { parseApiError } from '@/utils/parseApiError'
import { formatTanggal } from '@/utils/formatTanggal'
import MonitoringService from '@/services/kursus/monitoring.service'
import useIzin from '@/utils/hooks/useIzin'
import { ROUTES } from '@/constants/route.constant'
import type { IPresensi, IAbsensiCoachPublic, ApiPaginatedResponse } from '@/@types/kursus.types'

// ─── helpers ──────────────────────────────────────────────────────────────────

function dateToStr(d: Date): string {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
}

/** Default range: 7 hari terakhir (hari ini − 6 hari s/d hari ini). */
function getDefaultRange(): [Date, Date] {
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - 6)
    return [start, end]
}

/** Ambil jam (HH:mm) dari "YYYY-MM-DD HH:mm:ss" (mysql2 dateStrings), ISO "…THH:mm:ss", atau "HH:mm:ss". */
function fmtTime(val: string | null | undefined): string {
    if (!val) return '-'
    const sep = val.includes('T') ? 'T' : val.includes(' ') ? ' ' : null
    const jam = sep ? val.split(sep).pop() ?? '' : val
    return jam.length >= 5 && jam[2] === ':' ? jam.slice(0, 5) : jam || '-'
}

/** Baris per permintaan saat memuat SEMUA data rentang tanggal. */
const BATAS_HALAMAN = 200
/** Pengaman loop bila meta.total backend tidak pernah tercapai. */
const MAKS_HALAMAN = 50

/**
 * Muat semua baris rentang tanggal (halaman demi halaman) supaya angka chip & filter
 * menghitung seluruh data, bukan hanya halaman yang sedang tampil. Baris kembar akibat
 * urutan backend bergeser antarhalaman dibuang lewat `kunci`.
 */
async function ambilSemua<T>(
    ambil: (page: number, limit: number) => Promise<ApiPaginatedResponse<T>>,
    kunci: (row: T) => string,
): Promise<T[]> {
    const hasil = new Map<string, T>()
    for (let page = 1; page <= MAKS_HALAMAN; page++) {
        const res = await ambil(page, BATAS_HALAMAN)
        const data = res.data ?? []
        data.forEach((row) => hasil.set(kunci(row), row))
        if (data.length === 0 || page * BATAS_HALAMAN >= (res.meta?.total ?? 0)) break
    }
    return [...hasil.values()]
}

// ─── status helpers ────────────────────────────────────────────────────────────

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

/** Nama hari 'YYYY-MM-DD' (dihitung di UTC tengah hari, sama seperti backend). */
function hariDariTanggal(tanggal: string): string {
    const d = new Date(`${tanggal}T12:00:00Z`)
    return Number.isNaN(d.getTime()) ? '-' : HARI[d.getUTCDay()]
}

/** Kelas yang di-reschedule bisa punya dua baris di tanggal yang sama — ini penanda baris pengganti. */
function KelasCell({ nama, pengganti }: { nama: string; pengganti: boolean }) {
    return (
        <span className="inline-flex items-center gap-2">
            <span>{nama}</span>
            {pengganti && (
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                    Pengganti
                </span>
            )}
        </span>
    )
}

function presensiBadge(status: number): { label: string; cls: string } {
    return status === 1
        ? { label: 'Hadir',       cls: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300' }
        : { label: 'Tidak Hadir', cls: 'bg-red-100 text-red-500 dark:bg-red-500/20 dark:text-red-400' }
}

function getCoachStatus(item: IAbsensiCoachPublic): { label: string; cls: string } {
    if (item.waktu_checkout) return { label: 'Selesai',         cls: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300' }
    if (item.waktu_checkin)  return { label: 'Sedang Mengajar', cls: 'bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300' }
    return                          { label: 'Belum Checkin',   cls: 'bg-red-100 text-red-500 dark:bg-red-500/20 dark:text-red-400' }
}

// ─── stat chip ────────────────────────────────────────────────────────────────

/** Chip ringkasan yang juga filter: chip aktif tampil penuh berwarna (`activeColor`). */
function StatChip({
    label,
    count,
    color,
    activeColor,
    active,
    onClick,
}: {
    label: string
    count: number
    color: string
    activeColor: string
    active: boolean
    onClick: () => void
}) {
    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${active ? activeColor : `${color} hover:brightness-95`}`}
        >
            <span className="text-sm font-bold">{count}</span>
            <span>{label}</span>
        </button>
    )
}

type FilterSiswa = 'semua' | 'hadir' | 'tidakHadir'
type FilterCoach = 'semua' | 'checkin' | 'selesai' | 'belum'

/** Status presensi disederhanakan: 1 = Hadir, selain itu (2 tidak hadir, 3 sakit, 4 izin) = Tidak Hadir. */
const cocokSiswa = (p: IPresensi, f: FilterSiswa) =>
    f === 'semua' || (f === 'hadir' ? p.status === 1 : p.status !== 1)

const cocokCoach = (c: IAbsensiCoachPublic, f: FilterCoach) =>
    f === 'semua' ||
    (f === 'checkin' && !!c.waktu_checkin) ||
    (f === 'selesai' && !!c.waktu_checkout) ||
    (f === 'belum' && !c.waktu_checkin)

const CHIP_TOTAL_AKTIF = 'border-primary bg-primary text-white'

/** Huruf kecil, spasi tepi dibuang, spasi ganda jadi satu ("KA  ADEL"). */
const rapikanNama = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')

/** Baris yang namanya memuat `kata` (tanpa peka huruf besar/kecil & spasi ganda); kata kosong → semua. */
function saringNama<T>(daftar: T[], kata: string, nama: (row: T) => string | null | undefined): T[] {
    const kunci = rapikanNama(kata)
    if (!kunci) return daftar
    return daftar.filter((row) => rapikanNama(nama(row) ?? '').includes(kunci))
}

/** Kotak cari nama di baris chip (siswa / coach). */
function KotakCari({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
    return (
        <div className="w-full sm:w-60">
            <Input
                size="sm"
                placeholder={placeholder}
                prefix={<HiOutlineSearch className="text-gray-400" />}
                suffix={
                    value ? (
                        <HiOutlineX
                            aria-label="Hapus pencarian"
                            className="text-gray-400 cursor-pointer hover:text-gray-600"
                            onClick={() => onChange('')}
                        />
                    ) : null
                }
                value={value}
                onChange={(e) => onChange(e.target.value)}
            />
        </div>
    )
}

// ─── detail (klik baris) ──────────────────────────────────────────────────────

/** Status presensi lengkap untuk detail; daftar & chip tetap dua status (Hadir / Tidak Hadir). */
function statusRinci(status: number): string {
    return status === 1 ? 'Hadir' : status === 3 ? 'Sakit' : status === 4 ? 'Izin' : 'Tidak Hadir'
}

function jamPresensi(p: IPresensi): string {
    const sp = p.sesi_pengganti
    if (sp?.jam_mulai && sp.jam_selesai) return `${sp.jam_mulai}–${sp.jam_selesai}`
    return p.jadwal ? `${p.jadwal.jam_mulai}–${p.jadwal.jam_selesai}` : '-'
}

function hariBaris(tanggal: string, kunciSesi: string | undefined, hariJadwal: string | undefined): string {
    return kunciSesi ? hariDariTanggal(tanggal) : hariJadwal ?? hariDariTanggal(tanggal)
}

function BarisDetail({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="flex gap-3 py-2 border-b border-gray-100 dark:border-gray-700 last:border-0">
            <span className="w-32 shrink-0 text-gray-500 dark:text-gray-400">{label}</span>
            <span className="font-medium text-gray-800 dark:text-gray-100 break-words min-w-0">{children}</span>
        </div>
    )
}

// ─── tabs config ──────────────────────────────────────────────────────────────

type TabKey = 'siswa' | 'coach'
const TABS: { key: TabKey; label: string }[] = [
    { key: 'siswa', label: 'Absensi Siswa' },
    { key: 'coach', label: 'Absensi Coach' },
]

// ─── main component ────────────────────────────────────────────────────────────

export default function MonitoringPage() {
    const router = useRouter()
    const { punya } = useIzin()
    const bolehLihatSiswa = punya('kursus_siswa.view')
    const [detailSiswa, setDetailSiswa] = useState<IPresensi | null>(null)
    const [detailCoach, setDetailCoach] = useState<IAbsensiCoachPublic | null>(null)
    const [activeTab, setActiveTab] = useState<TabKey>('siswa')
    const [range, setRange] = useState<[Date, Date]>(getDefaultRange)
    // Nilai mentah picker: saat user baru memilih tanggal pertama, nilainya [start, null].
    // Harus ikut disimpan agar picker (controlled) bisa menampilkan pilihan pertama;
    // `range` (dan fetch) hanya berubah setelah kedua tanggal lengkap.
    const [pickerValue, setPickerValue] = useState<[Date | null, Date | null]>(getDefaultRange)
    const dari = dateToStr(range[0])
    const sampai = dateToStr(range[1])
    const subtitle = dari === sampai ? formatTanggal(dari) : `${formatTanggal(dari)} – ${formatTanggal(sampai)}`

    // Siswa state — semua baris rentang tanggal; filter & halaman dihitung di sini.
    const [siswaList, setSiswaList]     = useState<IPresensi[]>([])
    const [loadingSiswa, setLoadingSiswa] = useState(false)
    const [siswaPage, setSiswaPage]     = useState(1)
    const [siswaPageSize]               = useState(20)
    const [filterSiswa, setFilterSiswa] = useState<FilterSiswa>('semua')
    const [cariSiswa, setCariSiswa]     = useState('')

    // Coach state
    const [coachList, setCoachList]     = useState<IAbsensiCoachPublic[]>([])
    const [loadingCoach, setLoadingCoach] = useState(false)
    const [coachPage, setCoachPage]     = useState(1)
    const [coachPageSize]               = useState(20)
    const [filterCoach, setFilterCoach] = useState<FilterCoach>('semua')
    const [cariCoach, setCariCoach]     = useState('')
    const [downloadingRekap, setDownloadingRekap] = useState(false)
    const [downloadingRekapSiswa, setDownloadingRekapSiswa] = useState(false)

    const fetchPresensi = useCallback(async () => {
        setLoadingSiswa(true)
        try {
            setSiswaList(await ambilSemua(
                (page, limit) => MonitoringService.getPresensiSiswa({ dari, sampai, page, limit }),
                (p) => p.id_presensi,
            ))
        } catch (err) {
            toast.push(<Notification type="danger" title={parseApiError(err)} />)
        } finally {
            setLoadingSiswa(false)
        }
    }, [dari, sampai])

    const fetchCoach = useCallback(async () => {
        setLoadingCoach(true)
        try {
            setCoachList(await ambilSemua(
                (page, limit) => MonitoringService.getAbsensiCoach({ dari, sampai, page, limit }),
                (c) => c.id_absensi,
            ))
        } catch (err) {
            toast.push(<Notification type="danger" title={parseApiError(err)} />)
        } finally {
            setLoadingCoach(false)
        }
    }, [dari, sampai])

    // Ketuk chip yang sedang aktif lagi → kembali ke semua (sama seperti aplikasi HP).
    const pilihFilterSiswa = (f: FilterSiswa) => {
        setFilterSiswa((lama) => (lama === f ? 'semua' : f))
        setSiswaPage(1)
    }
    const pilihFilterCoach = (f: FilterCoach) => {
        setFilterCoach((lama) => (lama === f ? 'semua' : f))
        setCoachPage(1)
    }

    // Pencarian nama menyaring lebih dulu, jadi angka chip ikut menyempit ke nama yang dicari.
    const siswaCocokNama = useMemo(
        () => saringNama(siswaList, cariSiswa, (p) => p.nama_siswa || p.siswa?.nama_siswa),
        [siswaList, cariSiswa],
    )
    const siswaTampil = useMemo(() => siswaCocokNama.filter((p) => cocokSiswa(p, filterSiswa)), [siswaCocokNama, filterSiswa])
    const ubahCariSiswa = (nilai: string) => {
        setCariSiswa(nilai)
        setSiswaPage(1)
    }
    const coachCocokNama = useMemo(
        () => saringNama(coachList, cariCoach, (c) => c.coach?.nama_karyawan),
        [coachList, cariCoach],
    )
    const coachTampil = useMemo(() => coachCocokNama.filter((c) => cocokCoach(c, filterCoach)), [coachCocokNama, filterCoach])
    const ubahCariCoach = (nilai: string) => {
        setCariCoach(nilai)
        setCoachPage(1)
    }
    const siswaHalaman = siswaTampil.slice((siswaPage - 1) * siswaPageSize, siswaPage * siswaPageSize)
    const coachHalaman = coachTampil.slice((coachPage - 1) * coachPageSize, coachPage * coachPageSize)

    const handleDownloadRekapCoach = useCallback(async () => {
        setDownloadingRekap(true)
        try {
            await MonitoringService.downloadRekapCoach({ dari, sampai })
            toast.push(<Notification type="success" title="Rekap coach diunduh" />)
        } catch (err) {
            toast.push(<Notification type="danger" title={parseApiError(err)} />)
        } finally {
            setDownloadingRekap(false)
        }
    }, [dari, sampai])

    const handleDownloadRekapSiswa = useCallback(async () => {
        setDownloadingRekapSiswa(true)
        try {
            await MonitoringService.downloadRekapSiswa({ dari, sampai })
            toast.push(<Notification type="success" title="Rekap siswa diunduh" />)
        } catch (err) {
            toast.push(<Notification type="danger" title={parseApiError(err)} />)
        } finally {
            setDownloadingRekapSiswa(false)
        }
    }, [dari, sampai])

    useEffect(() => { setSiswaPage(1); fetchPresensi() }, [dari, sampai]) // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { setCoachPage(1); fetchCoach() },   [dari, sampai]) // eslint-disable-line react-hooks/exhaustive-deps

    // ─── columns ─────────────────────────────────────────────────────────────

    const siswaColumns: ColumnDef<IPresensi>[] = [
        { header: 'No', id: 'no', size: 60,
          cell: ({ row }) => (siswaPage - 1) * siswaPageSize + row.index + 1 },
        { header: 'Tanggal', id: 'tanggal', size: 120,
          cell: ({ row }) => formatTanggal(row.original.tanggal) },
        { header: 'Nama Siswa', accessorKey: 'nama_siswa', size: 220,
          cell: ({ row }) => (
              <span className="font-medium text-gray-800 dark:text-gray-100">
                  {row.original.nama_siswa || row.original.siswa?.nama_siswa || '-'}
              </span>
          ) },
        { header: 'Kelas', id: 'kelas', size: 200,
          cell: ({ row }) => (
              <KelasCell nama={row.original.jadwal?.nama_kelas ?? '-'} pengganti={!!row.original.kunci_sesi} />
          ) },
        // Pertemuan pengganti bisa di hari & jam lain dari jadwal rutin.
        { header: 'Hari', id: 'hari', size: 100,
          cell: ({ row }) => row.original.kunci_sesi
              ? hariDariTanggal(row.original.tanggal)
              : row.original.jadwal?.hari ?? '-' },
        { header: 'Jam', id: 'jam', size: 120,
          cell: ({ row }) => {
              const sp = row.original.sesi_pengganti
              if (sp?.jam_mulai && sp.jam_selesai) return `${sp.jam_mulai}–${sp.jam_selesai}`
              const j = row.original.jadwal
              return j ? `${j.jam_mulai}–${j.jam_selesai}` : '-'
          } },
        { header: 'Status', id: 'status', size: 140,
          cell: ({ row }) => {
              const s = presensiBadge(row.original.status)
              return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${s.cls}`}>{s.label}</span>
          } },
    ]

    const coachColumns: ColumnDef<IAbsensiCoachPublic>[] = [
        { header: 'No', id: 'no', size: 60,
          cell: ({ row }) => (coachPage - 1) * coachPageSize + row.index + 1 },
        { header: 'Tanggal', id: 'tanggal', size: 120,
          cell: ({ row }) => formatTanggal(row.original.tanggal) },
        { header: 'Nama Coach', id: 'coach', size: 220,
          cell: ({ row }) => (
              <span className="font-medium text-gray-800 dark:text-gray-100">
                  {row.original.coach?.nama_karyawan ?? '-'}
              </span>
          ) },
        { header: 'Kelas', id: 'kelas', size: 200,
          cell: ({ row }) => (
              <KelasCell nama={row.original.jadwal?.nama_kelas ?? '-'} pengganti={!!row.original.kunci_sesi} />
          ) },
        { header: 'Hari', id: 'hari', size: 100,
          cell: ({ row }) => row.original.kunci_sesi
              ? hariDariTanggal(row.original.tanggal)
              : row.original.jadwal?.hari ?? '-' },
        { header: 'Checkin', id: 'checkin', size: 110,
          cell: ({ row }) => {
              const t = fmtTime(row.original.waktu_checkin)
              return t === '-'
                  ? <span className="text-gray-400">-</span>
                  : <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{t}</span>
          } },
        { header: 'Checkout', id: 'checkout', size: 110,
          cell: ({ row }) => {
              const t = fmtTime(row.original.waktu_checkout)
              return t === '-'
                  ? <span className="text-gray-400">-</span>
                  : <span className="text-violet-600 dark:text-violet-400 font-semibold">{t}</span>
          } },
        { header: 'Status', id: 'status', size: 150,
          cell: ({ row }) => {
              const s = getCoachStatus(row.original)
              return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${s.cls}`}>{s.label}</span>
          } },
    ]

    // ─── stats ────────────────────────────────────────────────────────────────

    const siswaStats = {
        hadir:      siswaCocokNama.filter(e => e.status === 1).length,
        tidakHadir: siswaCocokNama.filter(e => e.status === 2 || e.status === 3 || e.status === 4).length,
    }
    const coachStats = {
        checkin: coachCocokNama.filter(e => !!e.waktu_checkin).length,
        selesai: coachCocokNama.filter(e => !!e.waktu_checkout).length,
        belum:   coachCocokNama.filter(e => !e.waktu_checkin).length,
    }

    // ─── render ───────────────────────────────────────────────────────────────

    return (
        <div className="flex flex-col gap-4">
            <Card bodyClass="p-0">
                {/* ── Header ── */}
                <div className="flex items-center justify-between px-4 pt-4 pb-0">
                    <div>
                        <h4 className="mb-0">Monitoring Kehadiran</h4>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                            {subtitle}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 max-w-full">
                        <DatePicker.DatePickerRange
                            value={pickerValue}
                            onChange={(value) => {
                                setPickerValue(value)
                                const [start, end] = value
                                if (start && end) {
                                    setRange(start <= end ? [start, end] : [end, start])
                                }
                            }}
                            inputtable
                            clearable={false}
                            placeholder="Pilih rentang tanggal"
                        />
                        <Button
                            size="sm"
                            variant="default"
                            icon={<HiOutlineRefresh />}
                            onClick={() => { fetchPresensi(); fetchCoach() }}
                        >
                            Refresh
                        </Button>
                    </div>
                </div>

                {/* ── Tab bar ── */}
                <div className="px-4 pt-3 border-b border-gray-100 dark:border-gray-700">
                    <div className="flex gap-0">
                        {TABS.map(tab => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveTab(tab.key)}
                                className={[
                                    'px-4 py-2 text-sm font-medium border-b-2 transition-colors',
                                    activeTab === tab.key
                                        ? 'border-primary text-primary'
                                        : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200',
                                ].join(' ')}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* ── Tab content ── */}
                <div className="pt-3">
                    {/* Absensi Siswa */}
                    {activeTab === 'siswa' && (
                        <>
                            <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
                                <KotakCari value={cariSiswa} onChange={ubahCariSiswa} placeholder="Cari nama siswa..." />
                                <StatChip label="Total"       count={siswaCocokNama.length} active={filterSiswa === 'semua'}      onClick={() => pilihFilterSiswa('semua')}      activeColor={CHIP_TOTAL_AKTIF}                          color="border-gray-200 text-gray-600 bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:bg-gray-700" />
                                <StatChip label="Hadir"       count={siswaStats.hadir}      active={filterSiswa === 'hadir'}      onClick={() => pilihFilterSiswa('hadir')}      activeColor="border-emerald-500 bg-emerald-500 text-white" color="border-emerald-200 text-emerald-600 bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-400 dark:bg-emerald-500/10" />
                                <StatChip label="Tidak Hadir" count={siswaStats.tidakHadir} active={filterSiswa === 'tidakHadir'} onClick={() => pilihFilterSiswa('tidakHadir')} activeColor="border-red-500 bg-red-500 text-white"         color="border-red-200 text-red-500 bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:bg-red-500/10" />
                                <Button
                                    className="ml-auto"
                                    size="sm"
                                    variant="default"
                                    icon={<HiOutlineDownload />}
                                    loading={downloadingRekapSiswa}
                                    onClick={handleDownloadRekapSiswa}
                                >
                                    Unduh Excel
                                </Button>
                            </div>
                            <DataTable
                                columns={siswaColumns}
                                data={siswaHalaman}
                                loading={loadingSiswa}
                                noData={!loadingSiswa && siswaTampil.length === 0}
                                pagingData={{ pageSize: siswaPageSize, pageIndex: siswaPage, total: siswaTampil.length }}
                                onPaginationChange={p => setSiswaPage(p)}
                                onRowClick={setDetailSiswa}
                                onSelectChange={() => {}}
                            />
                        </>
                    )}

                    {/* Absensi Coach */}
                    {activeTab === 'coach' && (
                        <>
                            <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
                                <KotakCari value={cariCoach} onChange={ubahCariCoach} placeholder="Cari nama coach..." />
                                <StatChip label="Total"   count={coachCocokNama.length} active={filterCoach === 'semua'}   onClick={() => pilihFilterCoach('semua')}   activeColor={CHIP_TOTAL_AKTIF}                          color="border-gray-200 text-gray-600 bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:bg-gray-700" />
                                <StatChip label="Checkin" count={coachStats.checkin} active={filterCoach === 'checkin'} onClick={() => pilihFilterCoach('checkin')} activeColor="border-emerald-500 bg-emerald-500 text-white" color="border-emerald-200 text-emerald-600 bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-400 dark:bg-emerald-500/10" />
                                <StatChip label="Selesai" count={coachStats.selesai} active={filterCoach === 'selesai'} onClick={() => pilihFilterCoach('selesai')} activeColor="border-violet-500 bg-violet-500 text-white"   color="border-violet-200 text-violet-600 bg-violet-50 dark:border-violet-500/30 dark:text-violet-400 dark:bg-violet-500/10" />
                                <StatChip label="Belum"   count={coachStats.belum}   active={filterCoach === 'belum'}   onClick={() => pilihFilterCoach('belum')}   activeColor="border-red-500 bg-red-500 text-white"         color="border-red-200 text-red-500 bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:bg-red-500/10" />
                                <Button
                                    className="ml-auto"
                                    size="sm"
                                    variant="default"
                                    icon={<HiOutlineDownload />}
                                    loading={downloadingRekap}
                                    onClick={handleDownloadRekapCoach}
                                >
                                    Unduh Excel
                                </Button>
                            </div>
                            <DataTable
                                columns={coachColumns}
                                data={coachHalaman}
                                loading={loadingCoach}
                                noData={!loadingCoach && coachTampil.length === 0}
                                pagingData={{ pageSize: coachPageSize, pageIndex: coachPage, total: coachTampil.length }}
                                onPaginationChange={p => setCoachPage(p)}
                                onRowClick={setDetailCoach}
                                onSelectChange={() => {}}
                            />
                        </>
                    )}
                </div>
            </Card>

            {/* ── Detail absen siswa (klik baris) ── */}
            <Dialog
                isOpen={!!detailSiswa}
                onClose={() => setDetailSiswa(null)}
                onRequestClose={() => setDetailSiswa(null)}
                width={480}
            >
                {detailSiswa && (() => {
                    const p = detailSiswa
                    const s = presensiBadge(p.status)
                    const idSiswa = p.id_siswa || p.siswa?.id_siswa
                    return (
                        <div>
                            <h5 className="mb-1">{p.nama_siswa || p.siswa?.nama_siswa || 'Siswa'}</h5>
                            <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${s.cls}`}>
                                {statusRinci(p.status)}
                            </span>
                            <div className="mt-4 text-sm">
                                <BarisDetail label="Tanggal">
                                    {hariBaris(p.tanggal, p.kunci_sesi, p.jadwal?.hari)}, {formatTanggal(p.tanggal)}
                                </BarisDetail>
                                <BarisDetail label="Kelas">
                                    <KelasCell nama={p.jadwal?.nama_kelas ?? '-'} pengganti={!!p.kunci_sesi} />
                                </BarisDetail>
                                <BarisDetail label="Jam">{jamPresensi(p)}</BarisDetail>
                                {p.siswa?.telepon && <BarisDetail label="Telepon">{p.siswa.telepon}</BarisDetail>}
                                {p.catatan?.trim() && <BarisDetail label="Catatan">{p.catatan}</BarisDetail>}
                            </div>
                            <div className="flex justify-end gap-2 mt-5">
                                <Button size="sm" variant="plain" onClick={() => setDetailSiswa(null)}>
                                    Tutup
                                </Button>
                                {idSiswa && bolehLihatSiswa && (
                                    <Button
                                        size="sm"
                                        variant="solid"
                                        onClick={() => router.push(ROUTES.KURSUS_SISWA_DETAIL(idSiswa))}
                                    >
                                        Lihat Detail Siswa
                                    </Button>
                                )}
                            </div>
                        </div>
                    )
                })()}
            </Dialog>

            {/* ── Detail sesi coach (klik baris) ── */}
            <Dialog
                isOpen={!!detailCoach}
                onClose={() => setDetailCoach(null)}
                onRequestClose={() => setDetailCoach(null)}
                width={480}
            >
                {detailCoach && (() => {
                    const c = detailCoach
                    const s = getCoachStatus(c)
                    const masuk = fmtTime(c.waktu_checkin)
                    const selesai = fmtTime(c.waktu_checkout)
                    return (
                        <div>
                            <h5 className="mb-1">{c.coach?.nama_karyawan ?? 'Coach'}</h5>
                            <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${s.cls}`}>
                                {s.label}
                            </span>
                            <div className="mt-4 text-sm">
                                <BarisDetail label="Tanggal">
                                    {hariBaris(c.tanggal, c.kunci_sesi, c.jadwal?.hari)}, {formatTanggal(c.tanggal)}
                                </BarisDetail>
                                <BarisDetail label="Kelas">
                                    <KelasCell nama={c.jadwal?.nama_kelas ?? '-'} pengganti={!!c.kunci_sesi} />
                                </BarisDetail>
                                {/* Jam masuk/selesai = jam jadwal (atau sesi pengganti), bukan jam aksi coach */}
                                <BarisDetail label="Jadwal">{masuk === '-' ? '-' : `${masuk}–${selesai}`}</BarisDetail>
                                {c.waktu_isi && (
                                    <BarisDetail label="Absen diisi">
                                        {formatTanggal(c.waktu_isi.slice(0, 10))} {fmtTime(c.waktu_isi)}
                                    </BarisDetail>
                                )}
                                {c.catatan?.trim() && <BarisDetail label="Catatan">{c.catatan}</BarisDetail>}
                            </div>
                            <div className="flex justify-end mt-5">
                                <Button size="sm" variant="plain" onClick={() => setDetailCoach(null)}>
                                    Tutup
                                </Button>
                            </div>
                        </div>
                    )
                })()}
            </Dialog>
        </div>
    )
}
