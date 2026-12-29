// src/lib/server/safe-error.ts
interface SafeErrorBody {
  message: string;
  code: string;
}

export function safeClientError(status: number): SafeErrorBody {
  switch (status) {
    case 400:
      return { message: "Permintaan tidak valid.", code: "bad_request" };
    case 401:
      return { message: "Sesi Anda telah berakhir. Silakan login ulang.", code: "unauthorized" };
    case 403:
      return { message: "Anda tidak memiliki akses.", code: "forbidden" };
    case 404:
      return { message: "Data tidak ditemukan.", code: "not_found" };
    case 409:
      return { message: "Terjadi konflik data.", code: "conflict" };
    case 413:
      return { message: "File terlalu besar.", code: "payload_too_large" };
    case 422:
      return { message: "Data yang dikirim tidak sesuai.", code: "unprocessable" };
    case 429:
      return { message: "Terlalu banyak permintaan. Coba lagi nanti.", code: "rate_limited" };
    case 500:
      return { message: "Terjadi kesalahan pada server.", code: "internal_error" };
    case 502:
      return { message: "Layanan sedang sibuk. Coba lagi.", code: "bad_gateway" };
    case 503:
      return { message: "Layanan belum siap.", code: "service_unavailable" };
    case 504:
      return { message: "Layanan memakan waktu terlalu lama.", code: "gateway_timeout" };
    default:
      return { message: "Terjadi kesalahan.", code: "unknown" };
  }
}