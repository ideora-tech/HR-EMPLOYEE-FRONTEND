/**
 * Font halaman /profil: Baloo 2 (judul) & Plus Jakarta Sans (isi).
 *
 * Dimuat browser pengunjung lewat <link> stylesheet Google Fonts (lihat ProfilSkyDance.tsx),
 * BUKAN next/font/google: next/font mengunduh font saat build, dan unduhan itu kadang gagal
 * ("TypeError: Cannot read properties of null (reading '1')" di loader next/font, Next 15.5)
 * sehingga seluruh deploy frontend ikut gagal. Kelas & CSS variable-nya ada di sky-dance.css.
 */
export const GOOGLE_FONTS_URL =
    'https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap'

/** Bentuknya sama dengan objek next/font sebelumnya supaya pemakai tidak perlu diubah. */
export const displayFont = { className: 'sky-font-display', variable: 'sky-font-display-var' }
export const bodyFont = { variable: 'sky-font-body-var' }
