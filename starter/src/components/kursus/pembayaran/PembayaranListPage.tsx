'use client'

import { useState, useEffect, useCallback, useMemo, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { Card, Input, Select, Button, Notification, toast, Pagination } from '@/components/ui'
import { HiOutlineSearch, HiOutlineX, HiPlusCircle } from 'react-icons/hi'
import TagihanService from '@/services/kursus/tagihan.service'
import PembayaranService from '@/services/kursus/pembayaran.service'
import TagihanFormPage from '@/components/kursus/tagihan/TagihanFormPage'
import BatalkanTagihanDialog from '@/components/kursus/tagihan/BatalkanTagihanDialog'
import PembayaranDetailModal from './PembayaranDetailModal'
import useIzin from '@/utils/hooks/useIzin'
import { parseApiError } from '@/utils/parseApiError'
import { formatRupiah } from '@/utils/formatNumber'
import TagihanGroupRow from './TagihanGroupRow'
import TagihanGroupCard from './TagihanGroupCard'
import type { ITagihan, IPembayaran, ICreateTagihanBulk } from '@/@types/kursus.types'

const STATUS_OPTIONS = [
    { value: '', label: 'Semua Status' },
    { value: '1', label: 'Menunggu' },
    { value: '2', label: 'Sebagian' },
    { value: '3', label: 'Lunas' },
    { value: '4', label: 'Dibatalkan' },
]

const PAGE_SIZE_OPTIONS = [
    { value: 10, label: '10 / halaman' },
    { value: 25, label: '25 / halaman' },
    { value: 50, label: '50 / halaman' },
]

const PembayaranListPageInner = () => {
    const searchParams = useSearchParams()
    const prefillSiswaId = searchParams.get('id_siswa') ?? undefined
    const prefillJadwalId = searchParams.get('id_jadwal') ?? undefined
    const { punya } = useIzin()
    // createBulk menambah item ke-2 dst. & diskon lewat endpoint ubah tagihan, jadi butuh keduanya.
    const bolehBuatTagihan = punya('kursus_tagihan.create') && punya('kursus_tagihan.update')

    // ── view mode ──
    const [view, setView] = useState<'list' | 'create'>(() =>
        prefillSiswaId && bolehBuatTagihan ? 'create' : 'list',
    )
    const [submitting, setSubmitting] = useState(false)

    // ── list state ──
    const [list, setList] = useState<ITagihan[]>([])
    const [loading, setLoading] = useState(false)
    const [total, setTotal] = useState(0)
    const [sumTotalHarga, setSumTotalHarga] = useState(0)
    const [sumTotalBayar, setSumTotalBayar] = useState(0)
    const [currentPage, setCurrentPage] = useState(1)
    const [pageSize, setPageSize] = useState(10)

    // ── filters ──
    const [searchInput, setSearchInput] = useState('')
    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState('')

    // ── expand / pembayaran cache ──
    const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())
    const [loadingExpandIds, setLoadingExpandIds] = useState<Set<string>>(new Set())
    const [pembayaranCache, setPembayaranCache] = useState<Record<string, IPembayaran[]>>({})

    // ── cetak tagihan ──
    const [cetakLoadingId, setCetakLoadingId] = useState<string | null>(null)

    // ── cetak pembayaran ──
    const [cetakPembayaranLoadingId, setCetakPembayaranLoadingId] = useState<string | null>(null)

    // ── view detail pembayaran ──
    const [viewTarget, setViewTarget] = useState<IPembayaran | null>(null)
    // Tagihan pemilik pembayaran yang sedang dilihat — ditampilkan di dialog "Untuk Tagihan".
    const [viewTagihan, setViewTagihan] = useState<ITagihan | null>(null)
    const [deletePembayaranLoading, setDeletePembayaranLoading] = useState(false)

    // ── batalkan tagihan ──
    const [batalkanTarget, setBatalkanTarget] = useState<ITagihan | null>(null)

    const fetchData = useCallback(async () => {
        setLoading(true)
        try {
            const res = await TagihanService.getAll({
                search: search || undefined,
                status: statusFilter ? Number(statusFilter) : undefined,
                page: currentPage,
                limit: pageSize,
            })
            if (res.success) {
                setList(res.data)
                setTotal(res.meta?.total ?? 0)
                setSumTotalHarga(res.meta?.sum_total_harga ?? 0)
                setSumTotalBayar(res.meta?.sum_total_bayar ?? 0)
            }
        } catch (err) {
            toast.push(<Notification type="danger" title={parseApiError(err)} />)
        } finally {
            setLoading(false)
        }
    }, [search, statusFilter, currentPage, pageSize])

    useEffect(() => { fetchData() }, [fetchData])

    const handleToggle = async (idTagihan: string) => {
        setExpandedIds((prev) => {
            const next = new Set(prev)
            if (next.has(idTagihan)) { next.delete(idTagihan) } else { next.add(idTagihan) }
            return next
        })
        if (pembayaranCache[idTagihan] !== undefined) return
        setLoadingExpandIds((prev) => new Set(prev).add(idTagihan))
        try {
            const res = await PembayaranService.getByTagihan(idTagihan)
            setPembayaranCache((prev) => ({ ...prev, [idTagihan]: res.data ?? [] }))
        } catch {
            setPembayaranCache((prev) => ({ ...prev, [idTagihan]: [] }))
        } finally {
            setLoadingExpandIds((prev) => {
                const next = new Set(prev); next.delete(idTagihan); return next
            })
        }
    }

    const handleCetak = async (tagihan: ITagihan) => {
        setCetakLoadingId(tagihan.id_tagihan)
        try {
            await TagihanService.cetak(tagihan.id_tagihan)
        } catch {
            toast.push(<Notification type="danger" title="Gagal mengunduh invoice" />)
        } finally {
            setCetakLoadingId(null)
        }
    }

    const handleViewPembayaran = (p: IPembayaran, tagihan: ITagihan) => {
        setViewTarget(p)
        setViewTagihan(tagihan)
    }

    const handleCetakPembayaran = async (p: IPembayaran) => {
        setCetakPembayaranLoadingId(p.id_pembayaran)
        try {
            await PembayaranService.cetak(p.id_pembayaran)
        } catch {
            toast.push(<Notification type="danger" title="Gagal membuka bukti bayar" />)
        } finally {
            setCetakPembayaranLoadingId(null)
        }
    }

    const handleDeletePembayaran = async (alasan: string) => {
        if (!viewTarget) return
        setDeletePembayaranLoading(true)
        try {
            await PembayaranService.remove(viewTarget.id_pembayaran, alasan)
            toast.push(<Notification type="success" title="Pembayaran berhasil dihapus" />)
            const idTagihan = viewTarget.id_tagihan
            setViewTarget(null)
            // invalidate cache for this tagihan so it reloads on next expand
            setPembayaranCache((prev) => {
                const next = { ...prev }
                delete next[idTagihan]
                return next
            })
            // refresh tagihan list (status may have changed)
            fetchData()
        } catch (err) {
            toast.push(<Notification type="danger" title={parseApiError(err)} />)
        } finally {
            setDeletePembayaranLoading(false)
        }
    }

    const handleBatalkan = async (alasan: string) => {
        if (!batalkanTarget) return
        const idTagihan = batalkanTarget.id_tagihan
        setSubmitting(true)
        try {
            await TagihanService.batalkan(idTagihan, alasan)
            toast.push(<Notification type="success" title="Tagihan berhasil dibatalkan" />)
            setBatalkanTarget(null)
            setPembayaranCache((prev) => {
                const next = { ...prev }
                delete next[idTagihan]
                return next
            })
            fetchData()
        } catch (err) {
            toast.push(<Notification type="danger" title={parseApiError(err)} />)
        } finally {
            setSubmitting(false)
        }
    }

    const handleCreateSubmit = async (payload: ICreateTagihanBulk) => {
        setSubmitting(true)
        try {
            await TagihanService.createBulk(payload)
            toast.push(<Notification type="success" title="Tagihan berhasil dibuat" />)
            setView('list')
            fetchData()
        } catch (err) {
            toast.push(<Notification type="danger" title={parseApiError(err)} />)
        } finally {
            setSubmitting(false)
        }
    }

    const commitSearch = () => { setSearch(searchInput); setCurrentPage(1) }
    const clearFilters = () => { setSearchInput(''); setSearch(''); setStatusFilter(''); setCurrentPage(1) }
    const hasFilter = !!(search || statusFilter)

    const pageSizeOptionsMemo = useMemo(() => PAGE_SIZE_OPTIONS, [])

    // ── create view ──────────────────────────────────────────────────────────
    if (view === 'create') {
        return (
            <TagihanFormPage
                submitting={submitting}
                initialSiswaId={prefillSiswaId}
                initialJadwalId={prefillJadwalId}
                onSubmit={handleCreateSubmit}
                onCancel={() => { setSubmitting(false); setView('list') }}
            />
        )
    }

    // ── list view ────────────────────────────────────────────────────────────
    return (
        <div className="flex flex-col gap-4">
            {/* KPI cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-1">Total Tagihan</p>
                    <p className="text-2xl font-bold text-violet-600 dark:text-violet-400">{formatRupiah(sumTotalHarga)}</p>
                    <p className="text-xs text-gray-400 mt-1">{total} tagihan dari filter aktif</p>
                </div>
                <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-1">Total Terbayar</p>
                    <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{formatRupiah(sumTotalBayar)}</p>
                    <p className="text-xs text-gray-400 mt-1">
                        {sumTotalHarga > 0
                            ? `${Math.round((sumTotalBayar / sumTotalHarga) * 100)}% dari total tagihan`
                            : 'Belum ada pembayaran'}
                    </p>
                </div>
            </div>

            <Card
                header={{
                    content: <h4 className="text-lg sm:text-xl">Riwayat Tagihan & Pembayaran</h4>,
                    className: 'flex-wrap gap-3',
                    extra: bolehBuatTagihan && (
                        <Button
                            variant="solid"
                            size="sm"
                            customColorClass={() => 'bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 text-white border-emerald-500'}
                            icon={<HiPlusCircle />}
                            onClick={() => setView('create')}
                        >
                            Buat Tagihan
                        </Button>
                    ),
                    bordered: false,
                }}
                bodyClass="p-0"
            >
                {/* Filters */}
                <div className="flex flex-wrap items-end gap-3 px-4 pt-4 pb-3">
                    <Input
                        className="min-w-[220px]"
                        placeholder="Cari nama siswa... (Enter)"
                        prefix={<HiOutlineSearch className="text-gray-400" />}
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && commitSearch()}
                        suffix={
                            searchInput ? (
                                <HiOutlineX
                                    className="cursor-pointer text-gray-400 hover:text-gray-600"
                                    onClick={() => { setSearchInput(''); setSearch(''); setCurrentPage(1) }}
                                />
                            ) : null
                        }
                    />
                    <Select
                        className="min-w-[160px]"
                        options={STATUS_OPTIONS}
                        value={STATUS_OPTIONS.find((o) => o.value === statusFilter)}
                        onChange={(opt) => {
                            setStatusFilter((opt as { value: string })?.value ?? '')
                            setCurrentPage(1)
                        }}
                    />
                    {hasFilter && (
                        <Button size="sm" variant="plain" onClick={clearFilters} icon={<HiOutlineX />}>
                            Reset Filter
                        </Button>
                    )}
                </div>

                {/* HP: kartu per tagihan — tabel 8 kolom tidak muat di layar sempit */}
                <div className="md:hidden border-t border-gray-100 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-700">
                    {loading && <p className="py-10 text-center text-sm text-gray-400">Memuat...</p>}
                    {!loading && list.length === 0 && (
                        <p className="py-10 text-center text-sm text-gray-400">Tidak ada data</p>
                    )}
                    {!loading && list.map((tagihan) => (
                        <TagihanGroupCard
                            key={tagihan.id_tagihan}
                            tagihan={tagihan}
                            expanded={expandedIds.has(tagihan.id_tagihan)}
                            loadingExpand={loadingExpandIds.has(tagihan.id_tagihan)}
                            pembayaran={pembayaranCache[tagihan.id_tagihan] ?? []}
                            cetakLoadingId={cetakLoadingId}
                            cetakPembayaranLoadingId={cetakPembayaranLoadingId}
                            onToggle={() => handleToggle(tagihan.id_tagihan)}
                            onBatalkan={setBatalkanTarget}
                            onCetak={handleCetak}
                            onViewPembayaran={handleViewPembayaran}
                            onCetakPembayaran={handleCetakPembayaran}
                            bolehCatatPembayaran={punya('kursus_pembayaran.create')}
                            bolehBatalkan={punya('kursus_tagihan.batalkan')}
                        />
                    ))}
                </div>

                {/* Desktop: tabel */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-700/10">
                                <th className="py-2 pl-3 pr-1 w-8"></th>
                                <th className="py-2 px-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-10">No</th>
                                <th className="py-2 px-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Siswa / Tagihan</th>
                                <th className="py-2 px-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Total</th>
                                <th className="py-2 px-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Terbayar</th>
                                <th className="py-2 px-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Sisa</th>
                                <th className="py-2 px-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                                <th className="py-2 px-3 w-28"></th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading && (
                                <tr>
                                    <td colSpan={8} className="py-10 text-center text-sm text-gray-400">Memuat...</td>
                                </tr>
                            )}
                            {!loading && list.length === 0 && (
                                <tr>
                                    <td colSpan={8} className="py-10 text-center text-sm text-gray-400">Tidak ada data</td>
                                </tr>
                            )}
                            {!loading && list.map((tagihan, i) => (
                                <TagihanGroupRow
                                    key={tagihan.id_tagihan}
                                    tagihan={tagihan}
                                    index={(currentPage - 1) * pageSize + i + 1}
                                    expanded={expandedIds.has(tagihan.id_tagihan)}
                                    loadingExpand={loadingExpandIds.has(tagihan.id_tagihan)}
                                    pembayaran={pembayaranCache[tagihan.id_tagihan] ?? []}
                                    cetakLoadingId={cetakLoadingId}
                                    cetakPembayaranLoadingId={cetakPembayaranLoadingId}
                                    onToggle={() => handleToggle(tagihan.id_tagihan)}
                                    onBatalkan={setBatalkanTarget}
                                    onCetak={handleCetak}
                                    onViewPembayaran={handleViewPembayaran}
                                    onCetakPembayaran={handleCetakPembayaran}
                                    bolehCatatPembayaran={punya('kursus_pembayaran.create')}
                                    bolehBatalkan={punya('kursus_tagihan.batalkan')}
                                />
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div className="flex flex-wrap items-center justify-between gap-3 mt-4 px-4 pb-4">
                    <Pagination
                        pageSize={pageSize}
                        currentPage={currentPage}
                        total={total}
                        onChange={(page) => setCurrentPage(page)}
                    />
                    <div style={{ minWidth: 130 }}>
                        <Select
                            size="sm"
                            menuPlacement="top"
                            isSearchable={false}
                            value={pageSizeOptionsMemo.find((o) => o.value === pageSize)}
                            options={pageSizeOptionsMemo}
                            onChange={(opt) => {
                                setPageSize((opt as { value: number })?.value ?? 10)
                                setCurrentPage(1)
                            }}
                        />
                    </div>
                </div>
            </Card>

            {/* Detail pembayaran modal */}
            <PembayaranDetailModal
                pembayaran={viewTarget}
                tagihan={viewTagihan}
                cetakLoading={cetakPembayaranLoadingId === viewTarget?.id_pembayaran}
                deleteLoading={deletePembayaranLoading}
                onClose={() => setViewTarget(null)}
                onCetak={() => viewTarget && handleCetakPembayaran(viewTarget)}
                onDelete={handleDeletePembayaran}
                bolehHapus={punya('kursus_pembayaran.delete')}
            />

            {/* Batalkan tagihan (alasan wajib) */}
            <BatalkanTagihanDialog
                tagihan={batalkanTarget}
                loading={submitting}
                onClose={() => setBatalkanTarget(null)}
                onConfirm={handleBatalkan}
            />
        </div>
    )
}

const PembayaranListPage = () => (
    <Suspense>
        <PembayaranListPageInner />
    </Suspense>
)

export default PembayaranListPage
