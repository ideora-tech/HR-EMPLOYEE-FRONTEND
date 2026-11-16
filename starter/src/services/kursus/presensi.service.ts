import ApiService from '@/services/ApiService'
import { API_ENDPOINTS } from '@/constants/api.constant'
import type {
    IPresensi,
    IPresensiJadwalEntry,
    IPresensiWithDetail,
    IPresensiSiswaResponse,
    ICreatePresensi,
    ICreateBatchPresensi,
    IUpdatePresensi,
    IPresensiQuery,
    ApiResponse,
    ApiPaginatedResponse,
} from '@/@types/kursus.types'

/** Pertemuan reguler — lawannya id sesi pengganti (satu kelas bisa punya dua pertemuan di satu tanggal). */
export const PERTEMUAN_REGULER = 'reguler'

const PresensiService = {
    async getAll(query?: IPresensiQuery): Promise<ApiPaginatedResponse<IPresensi>> {
        const params = new URLSearchParams()
        if (query?.search) params.append('search', query.search)
        if (query?.bulan) params.append('bulan', query.bulan)
        if (query?.tanggal) params.append('tanggal', query.tanggal)
        if (query?.id_jadwal_kelas) params.append('id_jadwal_kelas', query.id_jadwal_kelas)
        if (query?.id_siswa) params.append('id_siswa', query.id_siswa)
        if (query?.page) params.append('page', String(query.page))
        if (query?.limit) params.append('limit', String(query.limit))

        const qs = params.toString()
        const url = qs
            ? `${API_ENDPOINTS.KURSUS.PRESENSI.BASE}?${qs}`
            : API_ENDPOINTS.KURSUS.PRESENSI.BASE

        return ApiService.fetchDataWithAxios<ApiPaginatedResponse<IPresensi>>({
            url,
            method: 'GET',
        })
    },

    async getById(id: string): Promise<ApiResponse<IPresensiWithDetail>> {
        return ApiService.fetchDataWithAxios<ApiResponse<IPresensiWithDetail>>({
            url: API_ENDPOINTS.KURSUS.PRESENSI.BY_ID(id),
            method: 'GET',
        })
    },

    /** Siswa + presensi satu pertemuan: reguler (default) atau sesi pengganti `pertemuan`. */
    async getByJadwal(
        id_jadwal: string,
        tanggal?: string,
        pertemuan: string = PERTEMUAN_REGULER,
    ): Promise<ApiResponse<IPresensiJadwalEntry[]>> {
        const params = new URLSearchParams({ pertemuan })
        if (tanggal) params.set('tanggal', tanggal)
        const qs = `?${params.toString()}`
        return ApiService.fetchDataWithAxios<ApiResponse<IPresensiJadwalEntry[]>>({
            url: `${API_ENDPOINTS.KURSUS.PRESENSI.BY_JADWAL(id_jadwal)}${qs}`,
            method: 'GET',
        })
    },

    async getBySiswa(id_siswa: string): Promise<IPresensiSiswaResponse> {
        return ApiService.fetchDataWithAxios<IPresensiSiswaResponse>({
            url: API_ENDPOINTS.KURSUS.PRESENSI.BY_SISWA(id_siswa),
            method: 'GET',
        })
    },

    async getBySiswaJadwal(
        id_jadwal: string,
        id_siswa: string,
        tanggal?: string,
    ): Promise<ApiResponse<IPresensi>> {
        const qs = tanggal ? `?tanggal=${tanggal}` : ''
        return ApiService.fetchDataWithAxios<ApiResponse<IPresensi>>({
            url: `${API_ENDPOINTS.KURSUS.PRESENSI.BY_SISWA_JADWAL(id_jadwal, id_siswa)}${qs}`,
            method: 'GET',
        })
    },

    async create(payload: ICreatePresensi): Promise<ApiResponse<IPresensi>> {
        return ApiService.fetchDataWithAxios<ApiResponse<IPresensi>, ICreatePresensi>({
            url: API_ENDPOINTS.KURSUS.PRESENSI.BASE,
            method: 'POST',
            data: payload,
        })
    },

    async batch(payload: ICreateBatchPresensi): Promise<ApiResponse<null>> {
        return ApiService.fetchDataWithAxios<ApiResponse<null>, ICreateBatchPresensi>({
            url: API_ENDPOINTS.KURSUS.PRESENSI.BATCH,
            method: 'POST',
            data: payload,
        })
    },

    async update(id: string, payload: IUpdatePresensi): Promise<ApiResponse<IPresensi>> {
        return ApiService.fetchDataWithAxios<ApiResponse<IPresensi>, IUpdatePresensi>({
            url: API_ENDPOINTS.KURSUS.PRESENSI.BY_ID(id),
            method: 'PATCH',
            data: payload,
        })
    },

    async remove(id: string): Promise<ApiResponse<null>> {
        return ApiService.fetchDataWithAxios<ApiResponse<null>>({
            url: API_ENDPOINTS.KURSUS.PRESENSI.BY_ID(id),
            method: 'DELETE',
        })
    },
}

export default PresensiService
