'use client'

import { useRouter } from 'next/navigation'
import {
    HiChevronDown,
    HiChevronRight,
    HiOutlineBan,
    HiOutlineCreditCard,
    HiOutlineDocumentDownload,
    HiOutlineEye,
} from 'react-icons/hi'
import { Button, Spinner } from '@/components/ui'
import { formatRupiah } from '@/utils/formatNumber'
import { ROUTES } from '@/constants/route.constant'
import type { ITagihan, IPembayaran } from '@/@types/kursus.types'

const TAGIHAN_STATUS: Record<number, { label: string; cls: string }> = {
    1: { label: 'Menunggu', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
    2: { label: 'Sebagian', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300' },
    3: { label: 'Lunas', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
    4: { label: 'Dibatalkan', cls: 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400' },
}

const STATUS_KONFIRMASI: Record<number, { label: string; cls: string }> = {
    0: { label: 'Pending', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
    1: { label: 'Dikonfirmasi', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
    2: { label: 'Ditolak', cls: 'bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-400' },
}

const METODE_LABEL: Record<string, string> = { TUNAI: 'Tunai', TRANSFER: 'Transfer', QRIS: 'QRIS' }

interface TagihanGroupCardProps {
    tagihan: ITagihan
    expanded: boolean
    loadingExpand: boolean
    pembayaran: IPembayaran[]
    cetakLoadingId: string | null
    cetakPembayaranLoadingId: string | null
    onToggle: () => void
    onBatalkan: (tagihan: ITagihan) => void
    onCetak: (tagihan: ITagihan) => void
    onViewPembayaran: (p: IPembayaran, tagihan: ITagihan) => void
    onCetakPembayaran: (p: IPembayaran) => void
    bolehCatatPembayaran: boolean
    bolehBatalkan: boolean
}

/**
 * Versi HP dari baris tagihan (TagihanGroupRow): tabel 8 kolom tidak muat di layar sempit,
 * jadi tiap tagihan tampil sebagai kartu — angka Total/Terbayar/Sisa berdampingan, aksi berupa
 * tombol berlabel (tooltip tidak bisa di-hover di HP), riwayat pembayaran dibuka di dalam kartu.
 */
const TagihanGroupCard = ({
    tagihan,
    expanded,
    loadingExpand,
    pembayaran,
    cetakLoadingId,
    cetakPembayaranLoadingId,
    onToggle,
    onBatalkan,
    onCetak,
    onViewPembayaran,
    onCetakPembayaran,
    bolehCatatPembayaran,
    bolehBatalkan,
}: TagihanGroupCardProps) => {
    const router = useRouter()
    const st = TAGIHAN_STATUS[tagihan.status]
    const sisa = tagihan.total_harga - tagihan.total_bayar
    const judulTagihan = tagihan.nama_tagihan ?? tagihan.nama_biaya ?? tagihan.periode_label ?? 'Tagihan'
    const canBayar = tagihan.status === 1 || tagihan.status === 2

    return (
        <div className="px-4 py-3">
            <button type="button" onClick={onToggle} className="w-full text-left flex items-start gap-2">
                <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-gray-800 dark:text-gray-100">{tagihan.nama_siswa}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 break-words">{judulTagihan}</p>
                    {tagihan.nomor_kwitansi && (
                        <p className="text-xs text-gray-400 font-mono">{tagihan.nomor_kwitansi}</p>
                    )}
                </div>
                {st && (
                    <span className={`shrink-0 text-xs font-semibold px-2 py-0.5 rounded ${st.cls}`}>{st.label}</span>
                )}
                <span className="shrink-0 text-gray-400 mt-0.5">
                    {loadingExpand ? <Spinner size={14} /> : expanded ? <HiChevronDown /> : <HiChevronRight />}
                </span>
            </button>

            <div className="grid grid-cols-3 gap-2 mt-2">
                <div>
                    <p className="text-[11px] uppercase tracking-wide text-gray-400">Total</p>
                    <p className="text-sm font-medium text-gray-700 dark:text-gray-200">{formatRupiah(tagihan.total_harga)}</p>
                </div>
                <div>
                    <p className="text-[11px] uppercase tracking-wide text-gray-400">Terbayar</p>
                    <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">{formatRupiah(tagihan.total_bayar)}</p>
                </div>
                <div>
                    <p className="text-[11px] uppercase tracking-wide text-gray-400">Sisa</p>
                    <p className={`text-sm font-semibold ${sisa > 0 ? 'text-red-500 dark:text-red-400' : 'text-gray-400'}`}>
                        {sisa > 0 ? formatRupiah(sisa) : '—'}
                    </p>
                </div>
            </div>

            <div className="flex flex-wrap gap-2 mt-3">
                <Button
                    size="xs"
                    icon={<HiOutlineDocumentDownload />}
                    loading={cetakLoadingId === tagihan.id_tagihan}
                    onClick={() => onCetak(tagihan)}
                >
                    Invoice
                </Button>
                {bolehCatatPembayaran && canBayar && (
                    <Button
                        size="xs"
                        icon={<HiOutlineCreditCard />}
                        onClick={() => router.push(`${ROUTES.KURSUS_TAGIHAN_CATAT_PEMBAYARAN}?id=${tagihan.id_tagihan}`)}
                    >
                        Catat Bayar
                    </Button>
                )}
                {bolehBatalkan && tagihan.status !== 4 && (
                    <Button
                        size="xs"
                        icon={<HiOutlineBan />}
                        customColorClass={() => 'text-red-500 border-red-200 hover:bg-red-50 dark:border-red-500/30 dark:hover:bg-red-500/10'}
                        onClick={() => onBatalkan(tagihan)}
                    >
                        Batalkan
                    </Button>
                )}
            </div>

            {expanded && !loadingExpand && (
                <div className="mt-3 rounded-lg bg-gray-50 dark:bg-gray-700/30 divide-y divide-gray-100 dark:divide-gray-700">
                    {tagihan.status === 4 && (
                        <p className="px-3 py-2 text-xs text-red-600 dark:text-red-400">
                            <span className="font-semibold">Dibatalkan</span>
                            {tagihan.alasan_batal ? `: ${tagihan.alasan_batal}` : ' — tanpa alasan tercatat'}
                        </p>
                    )}
                    {pembayaran.length === 0 && (
                        <p className="px-3 py-2 text-xs text-gray-400 italic">Belum ada pembayaran tercatat</p>
                    )}
                    {pembayaran.map((p) => {
                        const sp = STATUS_KONFIRMASI[p.status_konfirmasi]
                        return (
                            <div key={p.id_pembayaran} className="px-3 py-2">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="text-sm text-gray-700 dark:text-gray-200">
                                            {p.tanggal_bayar?.substring(0, 10) ?? '—'}
                                            <span className="text-gray-400"> · {METODE_LABEL[p.metode] ?? p.metode}</span>
                                        </p>
                                        {sp && (
                                            <span className={`inline-block mt-1 text-xs font-semibold px-2 py-0.5 rounded ${sp.cls}`}>
                                                {sp.label}
                                            </span>
                                        )}
                                    </div>
                                    <p className="shrink-0 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                                        {formatRupiah(p.jumlah)}
                                    </p>
                                </div>
                                <div className="flex gap-2 mt-2">
                                    <Button size="xs" icon={<HiOutlineEye />} onClick={() => onViewPembayaran(p, tagihan)}>
                                        Detail
                                    </Button>
                                    <Button
                                        size="xs"
                                        icon={<HiOutlineDocumentDownload />}
                                        loading={cetakPembayaranLoadingId === p.id_pembayaran}
                                        onClick={() => onCetakPembayaran(p)}
                                    >
                                        Bukti Bayar
                                    </Button>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}
        </div>
    )
}

export default TagihanGroupCard
